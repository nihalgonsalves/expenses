import { useQuery } from "@tanstack/react-query";
import { DownloadIcon } from "lucide-react";

import type { Sheet } from "@nihalgonsalves/expenses-shared/types/sheet";

import { requestExport } from "../../api/request-export";
import { transactionQueries } from "../../api/transaction.functions";
import { moneyToString } from "../../utils/money";
import { Button } from "../ui/button";

export const PersonalSheetExportSection = ({
  personalSheet,
}: {
  personalSheet: Sheet;
}) => {
  const { refetch } = useQuery(
    transactionQueries.personalSheetTransactions.queryOptions(
      {
        personalSheetId: personalSheet.id,
      },
      { enabled: false },
    ),
  );

  const exportSheet = (filetype: "json" | "csv") => {
    void requestExport(
      personalSheet.id,
      personalSheet.name,
      filetype,
      async () => {
        const { data } = await refetch({ throwOnError: true });

        // should not be possible with throwOnError: true
        if (!data) throw new Error("Unknown Error");

        return {
          columns: [
            "id",
            "category",
            "description",
            "spent_at",
            "currency_code",
            "amount_decimal",
            "money_amount",
            "money_scale",
          ],
          rows: data.transactions.map(
            ({ id, category, description, spentAt, money }) => ({
              id,
              category,
              description,
              spent_at: spentAt,
              currency_code: money.currencyCode,
              amount_decimal: moneyToString(money),
              money_amount: money.amount,
              money_scale: money.scale,
            }),
          ),
        };
      },
    );
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          exportSheet("json");
        }}
      >
        <DownloadIcon className="mr-2" /> Export .json
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          exportSheet("csv");
        }}
      >
        <DownloadIcon className="mr-2" /> Export .csv
      </Button>
    </>
  );
};
