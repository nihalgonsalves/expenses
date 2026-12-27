import { useQuery } from "@tanstack/react-query";
import { DownloadIcon } from "lucide-react";

import type { GroupSheetByIdResponse } from "@nihalgonsalves/expenses-shared/types/sheet";

import { requestExport } from "../../api/request-export";
import { transactionQueries } from "../../api/transaction.functions";
import { getGroupSheetExport } from "../../utils/group-sheet-export";
import { Button } from "../ui/button";

export const GroupSheetExportSection = ({
  groupSheet,
}: {
  groupSheet: GroupSheetByIdResponse;
}) => {
  const { refetch } = useQuery(
    transactionQueries.groupSheetTransactions.queryOptions(
      {
        groupSheetId: groupSheet.id,
      },
      { enabled: false },
    ),
  );

  const exportSheet = (filetype: "json" | "csv") => {
    void requestExport(groupSheet.id, groupSheet.name, filetype, async () => {
      const { data } = await refetch({ throwOnError: true });

      // should not be possible with throwOnError: true
      if (!data) throw new Error("Unknown Error");

      return getGroupSheetExport(groupSheet.participants, data.transactions);
    });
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
