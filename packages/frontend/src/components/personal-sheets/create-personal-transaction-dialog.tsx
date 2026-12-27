import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { Sheet } from "@nihalgonsalves/expenses-shared/types/sheet";
import {
  ZCreatePersonalSheetTransactionScheduleInput,
  ZFirstOccurrenceAt,
  ZCreatePersonalSheetTransactionInput,
  ZRecurrenceRule,
  type RecurrenceFrequency,
} from "@nihalgonsalves/expenses-shared/types/transaction";
import type { TransactionDraft } from "@nihalgonsalves/expenses-shared/types/transaction-draft";

import {
  currencyConversionQueries,
  useCurrencyConversion,
} from "../../api/currency-conversion.functions";
import { useQueryClient } from "../../api/query-client";
import {
  transactionMutations,
  transactionQueries,
} from "../../api/transaction.functions";
import { sheetQueries } from "../../api/sheet.functions";
import { transactionDraftQueries } from "../../api/transaction-draft.functions";
import { usePreferredCurrencyCode } from "../../state/preferences";
import { useNavigatorOnLine } from "../../state/use-navigator-on-line";
import { toMoneyValues } from "../../utils/money";
import {
  dateTimeLocalToZonedISOString,
  nowForDateTimeInput,
} from "../../utils/temporal";
import { CurrencySpan } from "../currency-span";
import { CategorySelect, OTHER_CATEGORY } from "../form/category-select";
import { CurrencySelect } from "../form/currency-select";
import { MoneyField } from "../form/money-field";
import { ResponsiveDialog, useDialog } from "../form/responsive-dialog";
import { Select, type SelectOption } from "../form/select";
import { ToggleButtonGroup } from "../form/toggle-button-group";
import { Button } from "../ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Input } from "../ui/input";
import { Separator } from "../ui/separator";
import {
  getDraftDefaultValues,
  getDraftTransactionType,
} from "../transaction-drafts/draft-default-values";
import type { RenderProp } from "../ui/utils";
import { haptics } from "bzzz";

const TYPE_OPTIONS = [
  {
    value: "EXPENSE",
    label: (
      <>
        <ArrowUpIcon className="mr-2 size-4" />
        Expense
      </>
    ),
  },
  {
    value: "INCOME",
    label: (
      <>
        <ArrowDownIcon className="mr-2 size-4" />
        Income
      </>
    ),
  },
] as const;

const RECURRENCE_OPTIONS = [
  {
    value: undefined,
    label: "No",
  },
  {
    value: "MONTHLY",
    label: "Every month",
  },
  {
    value: "WEEKLY",
    label: "Every week",
  },
] satisfies SelectOption<RecurrenceFrequency>[];

const formSchema = ZCreatePersonalSheetTransactionInput.extend(
  ZCreatePersonalSheetTransactionScheduleInput.shape,
)
  .omit({
    money: true,
    originalMoney: true,
    personalSheetId: true,
    // replace these differing parameters with `dateTime`
    spentAt: true,
    firstOccurrenceAt: true,
  })
  .extend({
    recurrenceRule: ZRecurrenceRule.partial().optional(),
    // can be blank when the user clears out the search box
    currencyCode: z
      .string("Currency is required")
      .min(1, "Currency is required")
      .optional(),
    amount: z.number().positive({ error: "Amount is required" }),
    dateTime: z.string().min(1, { error: "Date & Time is required" }),
  })
  .superRefine(({ recurrenceRule, dateTime }, ctx) => {
    if (!recurrenceRule?.freq || !dateTime) return;

    const { error } = ZFirstOccurrenceAt.safeParse(
      dateTimeLocalToZonedISOString(dateTime),
    );

    if (error) {
      ctx.addIssue({
        code: "custom",
        path: ["dateTime"],
        message: error.issues[0]?.message,
      });
    }
  });

// we need a PlainDate for useCurrencyConversion but if a user hits backspace on
// the input[type=date], it becomes an empty string and throws an error.
// fallback to the current date in that case
const safeParseDateString = (dateString: string) => {
  try {
    return Temporal.PlainDate.from(dateString);
  } catch {
    return Temporal.PlainDate.from(nowForDateTimeInput());
  }
};

const CreatePersonalTransactionForm = ({
  personalSheet,
  draft,
}: {
  personalSheet: Sheet;
  draft: TransactionDraft | undefined;
}) => {
  const dialog = useDialog();
  const [preferredCurrencyCode] = usePreferredCurrencyCode();
  // only used as the initial form values
  const [draftDefaultValues] = useState(() =>
    getDraftDefaultValues(draft, preferredCurrencyCode),
  );

  const navigate = useNavigate();
  const onLine = useNavigatorOnLine();

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      type: getDraftTransactionType(draft),
      ...draftDefaultValues,
      category: OTHER_CATEGORY,
    },
  });

  const type = useWatch({ name: "type", control: form.control });

  const amount = useWatch({ name: "amount", control: form.control });
  const currencyCode = useWatch({
    name: "currencyCode",
    control: form.control,
  });
  const dateTime = useWatch({ name: "dateTime", control: form.control });
  const recurrenceRule = useWatch({
    name: "recurrenceRule",
    control: form.control,
  });

  const currencyCodeOrSheetDefault = currencyCode || personalSheet.currencyCode;

  const [, moneySnapshot] = toMoneyValues(amount, currencyCodeOrSheetDefault);

  const {
    supportedCurrencies,
    frequentCurrencies,
    targetSnapshot: convertedMoneySnapshot,
  } = useCurrencyConversion(
    safeParseDateString(dateTime),
    currencyCodeOrSheetDefault,
    personalSheet.currencyCode,
    moneySnapshot,
  );

  const { invalidate } = useQueryClient();
  const {
    mutateAsync: createPersonalSheetTransaction,
    isPending: noScheduleMutationIsPending,
  } = useMutation(transactionMutations.createPersonalSheetTransaction());

  const {
    mutateAsync: createPersonalSheetTransactionSchedule,
    isPending: scheduleMutationIsPending,
  } = useMutation(
    transactionMutations.createPersonalSheetTransactionSchedule(),
  );

  const isPending = noScheduleMutationIsPending || scheduleMutationIsPending;

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    const commonValues = {
      type: values.type,
      personalSheetId: personalSheet.id,
      category: values.category,
      description: values.description,
    };

    try {
      if (values.recurrenceRule?.freq) {
        await createPersonalSheetTransactionSchedule({
          ...commonValues,
          money: moneySnapshot,
          firstOccurrenceAt: dateTimeLocalToZonedISOString(dateTime),
          recurrenceRule: {
            freq: values.recurrenceRule.freq,
          },
        });
        await navigate({
          to: `/sheets/$sheetId`,
          params: { sheetId: personalSheet.id },
          replace: true,
        });
      } else {
        await createPersonalSheetTransaction({
          ...commonValues,
          money: convertedMoneySnapshot ?? moneySnapshot,
          ...(convertedMoneySnapshot ? { originalMoney: moneySnapshot } : {}),
          spentAt: dateTimeLocalToZonedISOString(dateTime),
          draftId: draft?.id,
        });
      }
    } catch (e) {
      haptics.error();
      throw e;
    }

    haptics.success();
    dialog.dismiss();

    await invalidate(
      transactionQueries.allUserTransactions.queryKey(),
      transactionQueries.futureTransactions.queryKey(),
      transactionQueries.personalSheetTransactions.queryKey({
        personalSheetId: personalSheet.id,
      }),
      transactionQueries.personalSheetTransactionSchedules.queryKey({
        personalSheetId: personalSheet.id,
      }),
      currencyConversionQueries.supportedCurrencies.queryKey(),
      transactionDraftQueries.drafts.queryKey(),
    );
  };

  const disabled = !onLine;

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit, () => {
          haptics.error();
        })}
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormControl>
                <ToggleButtonGroup
                  className="grid grid-cols-2"
                  options={TYPE_OPTIONS}
                  value={field.value}
                  setValue={field.onChange}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator className="my-2" />

        <div className="flex gap-4">
          <div className="grow">
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>
                    Amount {type === "EXPENSE" ? "spent" : "received"}
                  </FormLabel>
                  <FormControl>
                    <MoneyField
                      className="grow"
                      currencyCode={currencyCode || "EUR"}
                      {...field}
                      onAmountChange={field.onChange}
                    />
                  </FormControl>

                  {convertedMoneySnapshot ? (
                    <FormDescription>
                      <CurrencySpan money={convertedMoneySnapshot} />
                    </FormDescription>
                  ) : null}

                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="currencyCode"
            render={({ field: { onChange, ...field } }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Currency</FormLabel>
                <FormControl>
                  {supportedCurrencies.includes(personalSheet.currencyCode) && (
                    <CurrencySelect
                      options={supportedCurrencies}
                      frequentOptions={frequentCurrencies}
                      {...field}
                      onValueChange={onChange}
                      disabled={Boolean(recurrenceRule?.freq)}
                    />
                  )}
                </FormControl>
                {recurrenceRule?.freq ? (
                  <FormDescription>
                    Recurring transactions use the sheet currency.
                  </FormDescription>
                ) : null}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="category"
          render={({ field: { onChange, ...field } }) => (
            <FormItem>
              <FormLabel>Category</FormLabel>
              <FormControl>
                <CategorySelect
                  placeholder="Select a category"
                  {...field}
                  onValueChange={onChange}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="dateTime"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {recurrenceRule?.freq ? "Starting Date & Time" : "Date & Time"}
              </FormLabel>
              <FormControl>
                <Input
                  type="datetime-local"
                  className="appearance-none"
                  data-chromatic="ignore"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* a draft is a one-off payment, and schedules can't consume drafts */}
        {draft ? null : (
          <FormField
            control={form.control}
            name="recurrenceRule.freq"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Recurring?</FormLabel>
                <FormControl>
                  <Select
                    options={RECURRENCE_OPTIONS}
                    {...field}
                    onChange={(frequency) => {
                      field.onChange(frequency);
                      if (frequency) {
                        form.setValue(
                          "currencyCode",
                          personalSheet.currencyCode,
                          {
                            shouldDirty: true,
                            shouldValidate: true,
                          },
                        );
                      }
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <Button
          className="w-full capitalize"
          type="submit"
          disabled={disabled}
          isLoading={isPending}
        >
          Add {type.toLocaleLowerCase()}
        </Button>
      </form>
    </Form>
  );
};

export const CreatePersonalTransactionDialog = ({
  render,
  sheetId,
  draft,
}: {
  render: RenderProp;
  sheetId: string;
  draft?: TransactionDraft | undefined;
}) => {
  const { data: personalSheet } = useQuery(
    sheetQueries.personalSheetById.queryOptions(sheetId),
  );

  return (
    <ResponsiveDialog
      triggerType="trigger"
      render={render}
      title="Add Transaction"
    >
      {personalSheet ? (
        <CreatePersonalTransactionForm
          personalSheet={personalSheet}
          draft={draft}
        />
      ) : null}
    </ResponsiveDialog>
  );
};
