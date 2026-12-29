import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { haptics } from "bzzz";
import { PlusIcon, CheckIcon } from "lucide-react";
import { useState } from "react";
import { useForm, useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { moneyToDinero } from "@nihalgonsalves/expenses-shared/money";
import type { GroupSheetByIdResponse } from "@nihalgonsalves/expenses-shared/types/sheet";
import type {
  TransactionType,
  TransactionWithSheet,
} from "@nihalgonsalves/expenses-shared/types/transaction";
import type { TransactionDraft } from "@nihalgonsalves/expenses-shared/types/transaction-draft";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import { usePreferredCurrencyCode } from "#/state/preferences";

import {
  currencyConversionQueries,
  useCurrencyConversion,
} from "../../api/currency-conversion.functions";
import { useQueryClient } from "../../api/query-client";
import { sheetQueries } from "../../api/sheet.functions";
import { transactionDraftQueries } from "../../api/transaction-draft.functions";
import {
  transactionMutations,
  transactionQueries,
} from "../../api/transaction.functions";
import { useNavigatorOnLine } from "../../state/use-navigator-on-line";
import { toMoneyValues } from "../../utils/money";
import {
  CURRENT_TIMEZONE,
  dateTimeLocalToZonedISOString,
} from "../../utils/temporal";
import { CurrencySpan } from "../currency-span";
import { CategorySelect, OTHER_CATEGORY } from "../form/category-select";
import { CurrencySelect } from "../form/currency-select";
import { MoneyField } from "../form/money-field";
import {
  ResponsiveDialog,
  useDialog,
  type DialogControls,
} from "../form/responsive-dialog";
import { getDraftDefaultValues } from "../transaction-drafts/draft-default-values";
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
import { LoadingSpinner } from "../ui/loading-spinner";
import { Separator } from "../ui/separator";

import { ParticipantSelect } from "./participant-select";
import {
  calcSplits,
  getDefaultRatios,
  SplitsFormSection,
} from "./splits-form-section";
import {
  formSchema,
  GroupTransactionSplitType,
} from "./transaction-form/form-schema";

const MetadataFormSection = ({
  groupSheet,
}: {
  groupSheet: GroupSheetByIdResponse;
}) => {
  const form = useFormContext<z.infer<typeof formSchema>>();
  const type = useWatch({ name: "type", control: form.control });

  return (
    <>
      <FormField
        control={form.control}
        name="paidOrReceivedById"
        render={({ field: { onChange, ...field } }) => (
          <FormItem className="flex flex-col">
            <FormLabel>
              {type === "EXPENSE" ? "Who paid?" : "Who received money?"}
            </FormLabel>
            <FormControl>
              <ParticipantSelect
                groupSheet={groupSheet}
                {...field}
                onValueChange={(newId) => {
                  if (!newId) return;

                  onChange(newId);
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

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
        name="spentAt"
        render={({ field }) => (
          <FormItem>
            <FormLabel>When?</FormLabel>
            <FormControl>
              <Input
                type="datetime-local"
                className="appearance-none"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
};

export const TransactionForm = ({
  groupSheet,
  me,
  type,
  draft,
}: {
  groupSheet: GroupSheetByIdResponse;
  me: User;
  type: Exclude<TransactionType, "TRANSFER">;
  draft?: TransactionDraft | undefined;
}) => {
  const dialog = useDialog();
  const [preferredCurrencyCode] = usePreferredCurrencyCode();
  // only used as the initial form values
  const [{ dateTime, ...draftDefaultValues }] = useState(() =>
    getDraftDefaultValues(draft, preferredCurrencyCode),
  );

  const { invalidate } = useQueryClient();
  const { mutateAsync: createGroupSheetTransaction, isPending } = useMutation(
    transactionMutations.createGroupSheetTransaction(),
  );

  const onLine = useNavigatorOnLine();

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      type,
      ...draftDefaultValues,
      category: OTHER_CATEGORY,
      spentAt: dateTime,
      paidOrReceivedById: me.id,
      splitType: GroupTransactionSplitType.Evenly,
      ratios: getDefaultRatios(groupSheet.participants),
    },
  });

  const amount = useWatch({ name: "amount", control: form.control });
  const currencyCode = useWatch({
    name: "currencyCode",
    control: form.control,
  });
  const spentAt = useWatch({ name: "spentAt", control: form.control });

  const currencyCodeOrGroupDefault = currencyCode || groupSheet.currencyCode;

  const [dineroValue, moneySnapshot] = toMoneyValues(
    amount,
    currencyCodeOrGroupDefault,
  );

  const {
    supportedCurrencies,
    frequentCurrencies,
    rate,
    targetSnapshot: convertedMoneySnapshot,
  } = useCurrencyConversion(
    Temporal.PlainDate.from(spentAt),
    currencyCodeOrGroupDefault,
    groupSheet.currencyCode,
    moneySnapshot,
  );
  const disabled = !onLine;

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    const splits = calcSplits(
      groupSheet.participants,
      currencyCodeOrGroupDefault,
      dineroValue,
      values.ratios,
    );

    const basePayload = {
      type,
      groupSheetId: groupSheet.id,
      paidOrReceivedById: values.paidOrReceivedById,
      description: values.description,
      category: values.category,
      spentAt: dateTimeLocalToZonedISOString(values.spentAt),
      draftId: draft?.id,
    };

    try {
      if (groupSheet.currencyCode === currencyCodeOrGroupDefault) {
        await createGroupSheetTransaction({
          ...basePayload,
          money: moneySnapshot,
          splits,
        });
      } else if (convertedMoneySnapshot) {
        await createGroupSheetTransaction({
          ...basePayload,
          money: convertedMoneySnapshot,
          originalMoney: moneySnapshot,
          splits: calcSplits(
            groupSheet.participants,
            currencyCodeOrGroupDefault,
            moneyToDinero(convertedMoneySnapshot),
            values.ratios,
          ),
        });
      } else {
        haptics.error();
        toast.error("Could not convert currency, please try again later");
        return;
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
      transactionQueries.groupSheetTransactions.queryKey({
        groupSheetId: groupSheet.id,
      }),
      transactionQueries.participantSummaries.queryKey(groupSheet.id),
      transactionQueries.simplifiedBalances.queryKey(groupSheet.id),
      currencyConversionQueries.supportedCurrencies.queryKey(),
      transactionDraftQueries.drafts.queryKey(),
    );
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit, () => {
          haptics.error();
        })}
        className="space-y-4"
      >
        <div className="flex gap-4">
          <div className="grow">
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>
                    {type === "EXPENSE"
                      ? "How much was spent?"
                      : "How much was received?"}
                  </FormLabel>
                  <FormControl>
                    <MoneyField
                      className="grow"
                      currencyCode={currencyCodeOrGroupDefault}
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
                  {supportedCurrencies.includes(groupSheet.currencyCode) && (
                    <CurrencySelect
                      options={supportedCurrencies}
                      frequentOptions={frequentCurrencies}
                      {...field}
                      onValueChange={onChange}
                    />
                  )}
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <MetadataFormSection groupSheet={groupSheet} />

        <Separator />

        <SplitsFormSection groupSheet={groupSheet} rate={rate} />

        <Button
          className="w-full capitalize"
          isLoading={isPending}
          type="submit"
          disabled={disabled}
        >
          <PlusIcon className="mr-2" /> Add {type.toLocaleLowerCase()}
        </Button>
      </form>
    </Form>
  );
};

export const EditTransactionForm = ({
  groupSheet,
  transaction,
}: {
  groupSheet: GroupSheetByIdResponse;
  transaction: TransactionWithSheet & {
    type: "EXPENSE" | "INCOME";
    sheetType: "GROUP";
  };
}) => {
  const dialog = useDialog();

  const { invalidate } = useQueryClient();
  const { mutateAsync: replaceGroupSheetTransaction, isPending } = useMutation(
    transactionMutations.replaceGroupSheetTransaction(),
  );

  const onLine = useNavigatorOnLine();

  const payersOrReceivers = transaction.participants.filter(
    ({ balance }) => balance.actual.amount !== 0,
  );
  const payerOrReceiver = payersOrReceivers.at(0);
  if (!payerOrReceiver || payersOrReceivers.length !== 1) {
    throw new Error(
      "Cannot edit transaction: expected exactly one payer or receiver",
    );
  }

  const ratios = transaction.participants.map(({ id, balance }) => ({
    participantId: id,
    ratio: Math.abs(balance.share.amount),
  }));

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      type: transaction.type,
      category: transaction.category,
      currencyCode:
        transaction.originalMoney?.currencyCode ??
        transaction.money.currencyCode,
      amount: Math.abs(
        transaction.originalMoney?.amount ?? transaction.money.amount,
      ),
      description: transaction.description,
      spentAt: Temporal.Instant.from(transaction.spentAt)
        .toZonedDateTimeISO(CURRENT_TIMEZONE)
        .toPlainDateTime()
        .round("minutes")
        .toString(),
      paidOrReceivedById: payerOrReceiver.id,
      // we don't know the original splitType when editing
      splitType: GroupTransactionSplitType.Amounts,
      ratios,
    },
  });

  const amount = useWatch({ name: "amount", control: form.control });
  const spentAt = useWatch({ name: "spentAt", control: form.control });
  const currencyCode = useWatch({
    name: "currencyCode",
    control: form.control,
  });
  const currencyCodeOrOriginal =
    currencyCode ||
    transaction.originalMoney?.currencyCode ||
    transaction.money.currencyCode;

  const [dineroValue, moneySnapshot] = toMoneyValues(
    amount,
    currencyCodeOrOriginal,
  );

  const {
    supportedCurrencies,
    frequentCurrencies,
    rate,
    targetSnapshot: convertedMoneySnapshot,
  } = useCurrencyConversion(
    Temporal.PlainDate.from(spentAt),
    currencyCodeOrOriginal,
    groupSheet.currencyCode,
    moneySnapshot,
  );
  const disabled = !onLine;

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    const splits = calcSplits(
      groupSheet.participants,
      currencyCodeOrOriginal,
      dineroValue,
      values.ratios,
    );

    const basePayload = {
      type: transaction.type,
      groupSheetId: groupSheet.id,
      paidOrReceivedById: values.paidOrReceivedById,
      description: values.description,
      category: values.category,
      spentAt: dateTimeLocalToZonedISOString(values.spentAt),
    };

    try {
      if (groupSheet.currencyCode === currencyCodeOrOriginal) {
        await replaceGroupSheetTransaction({
          ...basePayload,
          transactionId: transaction.id,
          money: moneySnapshot,
          splits,
        });
      } else if (convertedMoneySnapshot) {
        await replaceGroupSheetTransaction({
          ...basePayload,
          transactionId: transaction.id,
          money: convertedMoneySnapshot,
          originalMoney: moneySnapshot,
          splits: calcSplits(
            groupSheet.participants,
            currencyCodeOrOriginal,
            moneyToDinero(convertedMoneySnapshot),
            values.ratios,
          ),
        });
      } else {
        haptics.error();
        toast.error("Could not convert currency, please try again later");
        return;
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
      transactionQueries.transaction.queryKey({
        sheetId: groupSheet.id,
        transactionId: transaction.id,
      }),
      transactionQueries.groupSheetTransactions.queryKey({
        groupSheetId: groupSheet.id,
      }),
      transactionQueries.participantSummaries.queryKey(groupSheet.id),
      transactionQueries.simplifiedBalances.queryKey(groupSheet.id),
      currencyConversionQueries.supportedCurrencies.queryKey(),
    );
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit, () => {
          haptics.error();
        })}
        className="space-y-4"
      >
        <div className="flex gap-4">
          <div className="grow">
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>
                    {transaction.type === "EXPENSE"
                      ? "How much was spent?"
                      : "How much was received?"}
                  </FormLabel>
                  <FormControl>
                    <MoneyField
                      className="grow"
                      currencyCode={currencyCodeOrOriginal}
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
                  {supportedCurrencies.includes(groupSheet.currencyCode) && (
                    <CurrencySelect
                      options={supportedCurrencies}
                      frequentOptions={frequentCurrencies}
                      {...field}
                      onValueChange={onChange}
                    />
                  )}
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <MetadataFormSection groupSheet={groupSheet} />

        <Separator />

        <SplitsFormSection groupSheet={groupSheet} rate={rate} />

        <Button
          className="w-full capitalize"
          isLoading={isPending}
          type="submit"
          disabled={disabled}
        >
          <CheckIcon className="mr-2" /> Update
        </Button>
      </form>
    </Form>
  );
};

const isNonTransferGroupTransaction = (
  transaction: TransactionWithSheet,
): transaction is TransactionWithSheet & {
  type: "EXPENSE" | "INCOME";
  sheetType: "GROUP";
} => transaction.sheetType === "GROUP" && transaction.type !== "TRANSFER";

export const EditTransactionDialog = ({
  sheetId,
  transactionId,
  dialogProps,
}: {
  sheetId: string;
  transactionId: string;
  dialogProps: DialogControls;
}) => {
  const { data, isLoading } = useQuery(
    transactionQueries.transaction.queryOptions({
      sheetId,
      transactionId,
    }),
  );
  const { data: groupSheetData } = useQuery(
    sheetQueries.groupSheetById.queryOptions(sheetId),
  );

  return (
    <ResponsiveDialog title="Edit Transaction" {...dialogProps}>
      {isLoading ? (
        <LoadingSpinner />
      ) : data && groupSheetData ? (
        !isNonTransferGroupTransaction(data) ? (
          <>Transfers cannot be edited</>
        ) : !data.participants.every(({ id }) =>
            groupSheetData.participants.some((p) => p.id === id),
          ) ? (
          <>
            This transaction includes someone who left the group, so it cannot
            be edited
          </>
        ) : (
          <EditTransactionForm transaction={data} groupSheet={groupSheetData} />
        )
      ) : null}
    </ResponsiveDialog>
  );
};
