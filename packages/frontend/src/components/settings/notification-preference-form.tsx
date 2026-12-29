import { zodResolver } from "@hookform/resolvers/zod";
import { useOs } from "@mantine/hooks";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { AlertTriangleIcon, Trash2Icon } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { ZPushSubscription } from "@nihalgonsalves/expenses-shared/types/notification";

import { useIsStandalone } from "#/utils/hooks/use-is-standalone";

import {
  notificationMutations,
  notificationQueries,
} from "../../api/notification.functions";
import { useSubscriptionEndpoint } from "../../state/preferences";
import { useNotificationPermission } from "../../utils/hooks/use-notification-permission";
import { useServiceWorkerRegistration } from "../../utils/hooks/use-service-worker-registration";
import { pwaInstallElementAtom } from "../pwa-install";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "../ui/form";
import { Switch } from "../ui/switch";

const formSchema = z.object({
  notificationsEnabled: z.boolean(),
});

export const NotificationPreferenceForm = () => {
  const os = useOs();
  const isStandalone = useIsStandalone();

  const { permission, request } = useNotificationPermission();
  const serviceWorkerRegistration = useServiceWorkerRegistration();
  const [endpoint, setEndpoint] = useSubscriptionEndpoint();

  const pwaInstallElement = useAtomValue(pwaInstallElementAtom);

  const queryClient = useQueryClient();
  const { data: applicationServerKey } = useQuery(
    notificationQueries.publicKey.queryOptions(),
  );
  const { data: subscriptions } = useQuery(
    notificationQueries.subscriptions.queryOptions(),
  );

  const { mutateAsync: upsertSubscription } = useMutation(
    notificationMutations.upsertSubscription(),
  );
  const { mutateAsync: deleteSubscription } = useMutation(
    notificationMutations.deleteSubscription(),
  );

  const thisDeviceSubscription = subscriptions?.find(
    (s) => s.endpoint === endpoint,
  );

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
  });

  useEffect(() => {
    form.reset({ notificationsEnabled: thisDeviceSubscription != null });
  }, [form, thisDeviceSubscription]);

  const onSubmit = async (data: z.infer<typeof formSchema>) => {
    if (!data.notificationsEnabled) {
      if (!thisDeviceSubscription) return;

      await deleteSubscription(thisDeviceSubscription.id);
      await setEndpoint(undefined);
      await queryClient.invalidateQueries({
        queryKey: notificationQueries.subscriptions.queryKey(),
      });
      return;
    }

    if (
      !applicationServerKey ||
      (permission === "default" && (await request()) !== "granted") ||
      !serviceWorkerRegistration
    ) {
      console.debug("[NotificationPreferenceForm] Push subscription failed", {
        applicationServerKey,
        permission,
        serviceWorkerRegistration,
      });

      return;
    }

    const rawSubscription =
      await serviceWorkerRegistration.pushManager.subscribe({
        applicationServerKey,
        userVisibleOnly: true,
      });

    const parsedSubscription = ZPushSubscription.parse(
      JSON.parse(JSON.stringify(rawSubscription)),
    );

    await upsertSubscription({
      // the subscription itself doesn't have the keys, and .toJSON() has only the endpoint.
      // stringify results in the correct object
      pushSubscription: parsedSubscription,
    });

    await setEndpoint(parsedSubscription.endpoint);

    await queryClient.invalidateQueries({
      queryKey: notificationQueries.subscriptions.queryKey(),
    });
  };

  const handleDeleteSubscription = async (id: string) => {
    await deleteSubscription(id);
    await queryClient.invalidateQueries({
      queryKey: notificationQueries.subscriptions.queryKey(),
    });
  };

  const disabled =
    permission === "denied" ||
    permission === "not_supported" ||
    !applicationServerKey;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        {permission === "denied" && (
          <Alert variant="destructive">
            <AlertTriangleIcon className="size-4" />
            <AlertTitle>You have denied notifications.</AlertTitle>
            <AlertDescription>
              Please allow them in your browser settings, and make sure that
              you&rsquo;re not using private browsing, which denies
              notifications automatically.
            </AlertDescription>
          </Alert>
        )}

        {permission === "not_supported" && (
          <Alert variant="default">
            <AlertTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4" />
              Push notifications are not supported in your browser or
              environment.
            </AlertTitle>
            <AlertDescription className="flex flex-col gap-2 py-4">
              {os === "ios" && !isStandalone && (
                <>
                  On iPhone and iPad, you&rsquo;ll need to add Expenses to your
                  Home Screen first
                  {pwaInstallElement && (
                    <Button
                      onClick={() => {
                        pwaInstallElement.showDialog();
                      }}
                    >
                      Install to Home Screen
                    </Button>
                  )}
                </>
              )}
              Make sure that you&rsquo;re not using private browsing, and that
              you&rsquo;re accessing this page over https.
              {import.meta.env.DEV ? (
                <strong>
                  This is a development environment, you need
                  VITE_ENABLE_DEV_PWA=1 for service worker support.
                </strong>
              ) : null}
            </AlertDescription>
          </Alert>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
            <FormField
              control={form.control}
              name="notificationsEnabled"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-xs">
                  <div className="space-y-0.5">
                    <FormLabel>Notifications on this device</FormLabel>
                    <FormDescription>
                      Receive push notifications on this device
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      disabled={disabled}
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        field.onChange(checked);
                        void form.handleSubmit(onSubmit)();
                      }}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </form>
        </Form>

        {subscriptions && subscriptions.length > 0 ? (
          <ul className="grid gap-4">
            {subscriptions.map((subscription) => (
              <li key={subscription.id} className="flex items-center text-sm">
                <div>
                  <span className="font-semibold">
                    {subscription.description}
                    {subscription.endpoint === endpoint && " – this device"}
                  </span>
                  <br />
                  Notifications enabled
                </div>
                <div className="grow" />
                <Button
                  variant="destructive"
                  className="text-2xl"
                  aria-label="Delete Subscription"
                  onClick={async () =>
                    handleDeleteSubscription(subscription.id)
                  }
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
};
