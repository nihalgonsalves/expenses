import { toast } from "sonner";

import { Button } from "../components/ui/button";
import { unparseCsv } from "../utils/csv";

type ExportData = {
  columns: readonly string[];
  rows: Record<string, unknown>[];
};

export const requestExport = async (
  sheetId: string,
  sheetName: string,
  type: "json" | "csv",
  fetch: () => Promise<ExportData>,
) => {
  const toastId = `${sheetId}-${type}`;

  const promise = fetch();

  toast.promise(promise, {
    loading: "Preparing download...",
    success: ({ columns, rows }: ExportData) => {
      const blob =
        type === "json"
          ? new Blob([JSON.stringify(rows, null, 2)], {
              type: "application/json",
            })
          : new Blob([unparseCsv(rows, columns)], { type: "text/csv" });

      const objectURL = URL.createObjectURL(blob);

      const filename = `${sheetId}-${sheetName
        .replace(/[^\w]/g, "_")
        .toLowerCase()}-${Temporal.Now.instant().epochMilliseconds}.${type}`;

      return {
        message: (
          <Button
            variant="outline"
            role="link"
            nativeButton={false}
            render={
              <a
                href={objectURL}
                download={filename}
                onClick={() => {
                  toast.dismiss(toastId);
                }}
              >
                Click to download .{type} file
              </a>
            }
          />
        ),
        closeButton: true,
        duration: Infinity,
      };
    },
    error: (e: unknown) => ({
      message: `Download failed: ${e instanceof Error ? e.message : "Unknown"}`,
      duration: 5_000,
    }),
    id: toastId,
  });

  await promise;
};
