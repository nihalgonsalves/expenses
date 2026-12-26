import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import {
  ZUpdatePersonalSheetTransactionInput,
  type TransactionWithSheet,
} from "@nihalgonsalves/expenses-shared/types/transaction";

import {
  currencyConversionQueries,
  useCurrencyConversion,
} from "../../api/currency-conversion.functions";
import { useQueryClient } from "../../api/query-client";
import {
  transactionMutations,
  transactionQueries,
} from "../../api/transaction.functions";
import { useNavigatorOnLine } from "../../state/use-navigator-on-line";
import { toMoneyValues } from "../../utils/money";
import {
  dateTimeLocalToZonedISOString,
  isoToTemporalZonedDateTime,
} from "../../utils/temporal";
import { CurrencySpan } from "../currency-span";
import { CategorySelect } from "../form/category-select";
import { CurrencySelect } from "../form/currency-select";
import { MoneyField } from "../form/money-field";
import {
  ResponsiveDialog,
  useDialog,
  type DialogControls,
} from "../form/responsive-dialog";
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
import { haptics } from "bzzz";

const formSchema = ZUpdatePersonalSheetTransactionInput.omit({
  id: true,
  type: true,
  personalSheetId: true,
  money: true,
  originalMoney: true,
}).extend({
  // the input's local date and time, converted when submitting
  spentAt: z.string().min(1, { error: "Required" }),
  // can be blank when the user clears out the search box
  currencyCode: z
    .string("Currency is required")
    .min(1, "Currency is required")
    .optional(),
  amount: z.number().positive({ error: "Amount is required" }),
});

const EditPersonalTransactionForm = ({
  data,
}: {
  data: TransactionWithSheet;
}) => {
  const { sheet: personalSheet, ...transaction } = data;

  const dialog = useDialog();

  const onLine = useNavigatorOnLine();

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      currencyCode:
        transaction.originalMoney?.currencyCode ?? personalSheet.currencyCode,
      category: transaction.category,
      amount: Math.abs(
        transaction.originalMoney?.amount ?? transaction.money.amount,
      ),
      description: transaction.description,
      spentAt: isoToTemporalZonedDateTime(transaction.spentAt)
        .toPlainDateTime()
        .toString(),
    },
  });
  const amount = useWatch({ name: "amount", control: form.control });
  const currencyCode = useWatch({
    name: "currencyCode",
    control: form.control,
  });
  const spentAt = useWatch({ name: "spentAt", control: form.control });

  const currencyCodeOrSheetDefault = currencyCode || personalSheet.currencyCode;

  const [, moneySnapshot] = toMoneyValues(amount, currencyCodeOrSheetDefault);

  const {
    supportedCurrencies,
    frequentCurrencies,
    targetSnapshot: convertedMoneySnapshot,
  } = useCurrencyConversion(
    Temporal.PlainDate.from(spentAt),
    currencyCodeOrSheetDefault,
    personalSheet.currencyCode,
    moneySnapshot,
  );

  const { invalidate } = useQueryClient();
  const { mutateAsync: updatePersonalSheetTransaction, isPending } =
    useMutation(transactionMutations.updatePersonalSheetTransaction());

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    const money = convertedMoneySnapshot ?? moneySnapshot;

    try {
      await updatePersonalSheetTransaction({
        id: transaction.id,
        // this should not be required, but the returned type has an extraneous 'TRANSFER' value
        type: z.enum(["EXPENSE", "INCOME"]).parse(transaction.type),
        personalSheetId: personalSheet.id,
        money,
        ...(convertedMoneySnapshot ? { originalMoney: moneySnapshot } : {}),
        category: values.category,
        description: values.description,
        spentAt: dateTimeLocalToZonedISOString(values.spentAt),
      });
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
        sheetId: data.sheet.id,
        transactionId: transaction.id,
      }),
      transactionQueries.personalSheetTransactions.queryKey({
        personalSheetId: personalSheet.id,
      }),
      transactionQueries.transaction.queryKey({
        sheetId: personalSheet.id,
        transactionId: transaction.id,
      }),
      currencyConversionQueries.supportedCurrencies.queryKey(),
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
        <div className="flex gap-4">
          <div className="grow">
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Amount</FormLabel>
                  <FormControl>
                    <MoneyField
                      className="grow"
                      currencyCode={currencyCodeOrSheetDefault}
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
                    />
                  )}
                </FormControl>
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
          name="spentAt"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Date & Time</FormLabel>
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

        <Button
          className="w-full"
          type="submit"
          disabled={disabled}
          isLoading={isPending}
        >
          Update
        </Button>
      </form>
    </Form>
  );
};

export const EditPersonalTransactionDialog = ({
  sheetId,
  transactionId,
  dialogProps,
}: {
  sheetId: string;
  transactionId: string;
  dialogProps: DialogControls;
}) => {
  const { data } = useQuery(
    transactionQueries.transaction.queryOptions({
      sheetId,
      transactionId,
    }),
  );

  return (
    <ResponsiveDialog title="Edit Transaction" {...dialogProps}>
      {data ? <EditPersonalTransactionForm data={data} /> : null}
    </ResponsiveDialog>
  );
};
