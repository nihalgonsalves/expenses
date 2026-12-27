import { useQuery, useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronsUpDownIcon,
  CheckIcon,
  MoreVerticalIcon,
  LogOutIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import type { Money } from "@nihalgonsalves/expenses-shared/money";
import type {
  BalanceSimplificationResponse,
  TransactionSummaryResponse,
} from "@nihalgonsalves/expenses-shared/types/transaction";

import { currencyConversionQueries } from "../../api/currency-conversion.functions";
import { useQueryClient } from "../../api/query-client";
import {
  transactionMutations,
  transactionQueries,
} from "../../api/transaction.functions";
import { sheetMutations, sheetQueries } from "../../api/sheet.functions";
import { useNavigatorOnLine } from "../../state/use-navigator-on-line";
import { Avatar } from "../avatar";
import { CurrencySpan } from "../currency-span";
import { ConfirmDialog } from "../form/confirm-dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { cn } from "../ui/utils";

import { ParticipantListItem } from "./participant-list-item";
import { haptics } from "bzzz";

export type ActorInfo = { id: string; isAdmin: boolean };

const PersonMenu = ({
  id,
  groupSheetId,
  balance,
  hasLeft,
  setIsInvalidating,
  actorInfo,
}: TransactionSummaryResponse[number] & {
  groupSheetId: string;
  setIsInvalidating: (val: boolean) => void;
  actorInfo: ActorInfo;
}) => {
  const onLine = useNavigatorOnLine();
  const navigate = useNavigate();

  const { invalidate } = useQueryClient();

  const { mutateAsync: deleteGroupSheetMember } = useMutation(
    sheetMutations.deleteGroupSheetMember(),
  );

  const handleDelete = async () => {
    setIsInvalidating(true);

    try {
      await deleteGroupSheetMember({
        groupSheetId,
        participantId: id,
      });

      await invalidate(
        sheetQueries.groupSheetById.queryKey(groupSheetId),
        transactionQueries.participantSummaries.queryKey(groupSheetId),
        transactionQueries.simplifiedBalances.queryKey(groupSheetId),
        currencyConversionQueries.supportedCurrencies.queryKey(),
      );

      if (actorInfo.id === id) {
        await navigate({ to: "/groups" });
      }
    } catch {
      // errors are shown by the query client
    } finally {
      setIsInvalidating(false);
    }
  };

  const visible =
    !hasLeft && (actorInfo.isAdmin ? actorInfo.id !== id : actorInfo.id === id);

  if (!visible) {
    return (
      <Button size="icon" variant="outline" disabled>
        <MoreVerticalIcon />
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            size="icon"
            variant="outline"
            aria-label="Member actions"
            className="bg-inherit"
          >
            <MoreVerticalIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={handleDelete}
          disabled={(!actorInfo.isAdmin && balance.amount !== 0) || !onLine}
        >
          {actorInfo.isAdmin ? (
            <>
              <Trash2Icon className="mr-2" /> Remove Participant
            </>
          ) : (
            <>
              <LogOutIcon className="mr-2" /> Leave
            </>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const BalanceText = ({ balance }: { balance: Money }) => {
  if (balance.amount === 0) {
    return <Badge variant="outline">Settled up</Badge>;
  }

  const amount = <CurrencySpan money={balance} signDisplay="never" />;

  if (balance.amount > 0) {
    return (
      <Badge
        variant="outline"
        className="border-red-200 text-red-600 shadow-none"
      >
        {amount}
      </Badge>
    );
  } else {
    return (
      <Badge
        variant="outline"
        className="border-green-200 text-green-600 shadow-none"
      >
        {amount}
      </Badge>
    );
  }
};

const TransferItem = ({
  groupSheetId,
  summary,
  transfer: t,
}: {
  groupSheetId: string;
  transfer: BalanceSimplificationResponse[number];
  summary: TransactionSummaryResponse[number];
}) => {
  const { invalidate } = useQueryClient();

  const { mutateAsync: createGroupSheetSettlement, isPending } = useMutation(
    transactionMutations.createGroupSheetSettlement(),
  );

  const handleSettleUp = async () => {
    await createGroupSheetSettlement({
      groupSheetId,
      fromId: t.from.id,
      toId: t.to.id,
      money: t.money,
    });

    await invalidate(
      transactionQueries.allUserTransactions.queryKey(),
      transactionQueries.futureTransactions.queryKey(),
      transactionQueries.groupSheetTransactions.queryKey({
        groupSheetId,
      }),
      transactionQueries.participantSummaries.queryKey(groupSheetId),
      transactionQueries.simplifiedBalances.queryKey(groupSheetId),
      currencyConversionQueries.supportedCurrencies.queryKey(),
    );
  };

  return (
    <div
      className="flex items-center gap-2 rounded-md border px-4 py-2 text-sm shadow-xs"
      key={`${t.from.id}_${t.to.id}`}
    >
      <span>
        {t.from.name} owes {t.to.name}
      </span>
      <span className="grow" />
      <Badge
        className={cn(
          "py-2 shadow-none",
          summary.id === t.from.id
            ? "bg-red-100 text-red-800 hover:bg-red-100"
            : "bg-green-100 text-green-800 hover:bg-green-100",
        )}
      >
        <CurrencySpan money={t.money} />
      </Badge>
      <ConfirmDialog
        onConfirm={handleSettleUp}
        triggerType="trigger"
        render={
          <Button
            isLoading={isPending}
            type="button"
            variant="outline"
            onClick={() => {
              haptics.selection();
            }}
          >
            <CheckIcon className="mr-2" /> Settled?
          </Button>
        }
        confirmLabel="Settle up"
        description={
          <>
            Log a transfer of{" "}
            <strong>
              <CurrencySpan money={t.money} />
            </strong>{" "}
            from <strong>{t.from.name}</strong> to <strong>{t.to.name}</strong>
          </>
        }
      />
    </div>
  );
};

const SummaryCard = ({
  summary,
  groupSheetId,
  actorInfo,
  transfers,
}: {
  summary: TransactionSummaryResponse[number];
  groupSheetId: string;
  actorInfo: ActorInfo;
  transfers: BalanceSimplificationResponse | undefined;
}) => {
  const [isInvalidating, setIsInvalidating] = useState(false);

  return (
    <Collapsible className="flex flex-col gap-4">
      <ParticipantListItem
        avatar={<Avatar name={summary.name} />}
        className={cn("flex grow flex-row", {
          "opacity-50": isInvalidating,
        })}
      >
        <div className="flex grow flex-col">
          <span className="font-semibold">
            {summary.name}
            {summary.hasLeft && (
              <span className="text-muted-foreground font-normal"> (left)</span>
            )}
          </span>
          <span>
            <BalanceText balance={summary.balance} />
          </span>
        </div>
        <CollapsibleTrigger
          disabled={transfers?.length === 0}
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={transfers?.length === 0 ? "Settled up" : "Toggle"}
            >
              {transfers?.length === 0 ? (
                <CheckIcon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronsUpDownIcon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          }
        />

        <PersonMenu
          groupSheetId={groupSheetId}
          setIsInvalidating={setIsInvalidating}
          actorInfo={actorInfo}
          {...summary}
        />
      </ParticipantListItem>
      <CollapsibleContent className="space-y-2">
        {transfers
          ?.filter((t) => t.from.id === summary.id || t.to.id === summary.id)
          .map((t) => (
            <TransferItem
              key={`${t.from.id}_${t.to.id}`}
              groupSheetId={groupSheetId}
              transfer={t}
              summary={summary}
            />
          ))}
      </CollapsibleContent>
    </Collapsible>
  );
};

export const BalanceSummary = ({
  groupSheetId,
  actorInfo,
}: {
  groupSheetId: string;
  actorInfo: ActorInfo;
}) => {
  const { data: summaries } = useQuery(
    transactionQueries.participantSummaries.queryOptions(groupSheetId),
  );

  const { data: transfers } = useQuery(
    transactionQueries.simplifiedBalances.queryOptions(groupSheetId),
  );

  return (
    <div className="flex flex-col gap-4">
      {summaries?.map((summary) => (
        <SummaryCard
          key={summary.id}
          groupSheetId={groupSheetId}
          summary={summary}
          actorInfo={actorInfo}
          transfers={transfers}
        />
      ))}
    </div>
  );
};
