import { useEffect, useState, type FC, type FormEvent } from "react";
import {
  ActionButton,
  Button,
  MainTable,
  Notification,
  Row,
  ScrollableTable,
  SearchBox,
  Switch,
  useNotify,
  usePortal,
  Spinner,
  CustomLayout,
  useToastNotification,
} from "@canonical/react-components";
import NotificationRow from "components/NotificationRow";
import SettingsExplanationTooltip from "pages/settings/SettingsExplanationTooltip";
import { fetchSettings, updateSettings } from "api/server";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "util/queryKeys";
import YamlForm from "components/forms/YamlForm";
import FormFooterLayout from "components/forms/FormFooterLayout";
import YamlConfirmation from "components/forms/YamlConfirmation";
import { getSettingsChanges, settingsToYaml } from "util/settingsYaml";
import { toConfigFields } from "util/config";
import PageHeader from "components/PageHeader";
import { useConfigOptions } from "context/useConfigOptions";
import { useSupportedFeatures } from "context/useSupportedFeatures";
import { useServerEntitlements } from "util/entitlements/server";
import { useClusteredSettings } from "context/useClusteredSettings";
import {
  type UserSetting,
  getConfigFieldClusteredValue,
  getUserSettings,
} from "util/settings";
import {
  getMovedSettingRow,
  getSettingRow,
  getUserSettingInputRow,
  getAddSettingButton,
} from "pages/settings/SettingsRow";
import ResourceLabel from "components/ResourceLabel";
import type { MainTableRow } from "@canonical/react-components/dist/components/MainTable/MainTable";
import type { ConfigField, LxdConfigPair } from "types/config";
import { useSearchParams } from "react-router-dom";

const Settings: FC = () => {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("query") ?? "");

  const [userSettings, setUserSettings] = useState<UserSetting[]>([]);
  const [isYaml, setYaml] = useState(false);
  const [yaml, setYamlText] = useState<string | undefined>(undefined);
  const [yamlBase, setYamlBase] = useState<LxdConfigPair | undefined>();
  const [yamlVersion, setYamlVersion] = useState(0);
  const [isSaving, setSaving] = useState(false);

  const notify = useNotify();
  const toastNotify = useToastNotification();
  const queryClient = useQueryClient();
  const { openPortal, closePortal, isOpen, Portal } = usePortal();

  const { settings, isSettingsLoading, settingsError } = useSupportedFeatures();

  useEffect(() => {
    if (userSettings.length === 0 && !isSettingsLoading) {
      setUserSettings(getUserSettings(settings?.config ?? {}));
    }
  }, [settings, isSettingsLoading]);

  const saveUserSetting = (index: number) => {
    const key = `user.${userSettings[index].key}`;
    const value = userSettings[index].value;

    const settingLabel = <ResourceLabel bold type="setting" value={key} />;
    updateSettings({ [key]: value })
      .then(() => {
        setUserSettings((prev) => {
          const copy = [...prev];
          copy[index].isSaved = true;
          copy[index].key = key;
          copy[index].default = value ?? "";
          return copy;
        });
        toastNotify.success(<>Setting {settingLabel} added.</>);
      })
      .catch((e) => {
        notify.failure(`Setting add failed`, e, settingLabel);
      });
  };

  const deleteUserSetting = (key: string) => {
    const index = userSettings.findIndex((s) => s.key === key);

    const settingLabel = <ResourceLabel bold type="setting" value={key} />;
    updateSettings({ [key]: "" })
      .then(() => {
        setUserSettings((prev) => {
          const copy = [...prev];
          copy.splice(index, 1);
          return copy;
        });
        toastNotify.success(<>Setting {settingLabel} deleted.</>);
      })
      .catch((e) => {
        notify.failure(`Setting delete failed`, e, settingLabel);
      });
  };

  const resetYaml = () => {
    setYamlText(undefined);
    setYamlBase(undefined);
    setYamlVersion((old) => old + 1);
  };

  // Keep the config the edit started from to only save what the user changed.
  const editYaml = (text: string) => {
    if (yaml === undefined) {
      setYamlBase(settings?.config ?? {});
    }

    setYamlText(text);
  };

  const toggleYaml = () => {
    if (!isYaml) {
      void queryClient.invalidateQueries({ queryKey: [queryKeys.settings] });
    }

    closePortal();
    notify.clear();
    resetYaml();
    setYaml(!isYaml);
  };

  const handleYamlSwitch = (e: FormEvent<HTMLInputElement>) => {
    if (yaml !== undefined) {
      openPortal(e);
      return;
    }

    toggleYaml();
  };

  const saveYaml = () => {
    let changes;
    try {
      changes = getSettingsChanges(
        yamlBase ?? settings?.config ?? {},
        yaml ?? "",
      );
    } catch (e) {
      notify.failure("Invalid YAML", e);
      return;
    }

    if (Object.keys(changes).length === 0) {
      resetYaml();
      return;
    }

    setSaving(true);
    updateSettings(changes)
      .then(async () => {
        const updated = await fetchSettings();
        setUserSettings(getUserSettings(updated.config ?? {}));
        queryClient.setQueryData([queryKeys.settings], updated);
        void queryClient.invalidateQueries({ queryKey: [queryKeys.settings] });
        notify.clear();
        resetYaml();
        toastNotify.success(<>Settings updated.</>);
      })
      .catch((e) => {
        notify.failure("Settings update failed", e);
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const matchesQuery = (configField: ConfigField) => {
    if (!query) {
      return true;
    }
    return (
      configField.key.toLowerCase().includes(query.toLowerCase()) ||
      configField.shortdesc?.toLowerCase().includes(query.toLowerCase())
    );
  };

  const { canEditServerConfiguration } = useServerEntitlements();

  const { data: configOptions, isLoading: isConfigOptionsLoading } =
    useConfigOptions();
  const { data: clusteredSettings = [], error: clusterError } =
    useClusteredSettings();

  if (clusterError) {
    notify.failure("Loading clustered settings failed", clusterError);
  }

  if (isConfigOptionsLoading || isSettingsLoading) {
    return <Spinner className="u-loader" text="Loading..." isMainComponent />;
  }

  if (settingsError) {
    notify.failure("Loading settings failed", settingsError);
  }

  const headers = [
    { content: "Group", className: "group" },
    { content: "Key", className: "key" },
    { content: "Value" },
  ];

  const configFields = toConfigFields(configOptions?.configs?.server ?? {});

  let lastCategory = "";
  const rows: MainTableRow[] = configFields
    .filter(matchesQuery)
    .map((configField) => {
      const clusteredValue = getConfigFieldClusteredValue(
        clusteredSettings,
        configField,
      );
      const isNewCategory = lastCategory !== configField.category;
      lastCategory = configField.category;
      return getSettingRow(
        configField,
        isNewCategory,
        clusteredValue,
        deleteUserSetting,
        settings,
      );
    });

  userSettings.filter(matchesQuery).forEach((setting, index) => {
    const isNewCategory = index === 0;

    const row = setting.isMovedToIdentityPage
      ? getMovedSettingRow(setting, isNewCategory)
      : setting.isSaved
        ? getSettingRow(setting, isNewCategory, {}, deleteUserSetting, settings)
        : getUserSettingInputRow(
            userSettings,
            index,
            setUserSettings,
            saveUserSetting,
          );

    rows.push(row);
  });

  if (!query) {
    rows.push(getAddSettingButton(setUserSettings));
  }

  return (
    <>
      <CustomLayout
        header={
          <PageHeader>
            <PageHeader.Left>
              <PageHeader.Title>
                <SettingsExplanationTooltip>
                  Settings
                </SettingsExplanationTooltip>
              </PageHeader.Title>
              {!isYaml && (
                <PageHeader.Search>
                  <SearchBox
                    name="search-setting"
                    type="text"
                    className="u-no-margin--bottom"
                    onChange={(value) => {
                      setQuery(value);
                    }}
                    placeholder="Search"
                    value={query}
                  />
                </PageHeader.Search>
              )}
            </PageHeader.Left>
            {canEditServerConfiguration() && (
              <PageHeader.BaseActions>
                <Switch
                  label="YAML Configuration"
                  checked={isYaml}
                  onChange={handleYamlSwitch}
                  disabled={isSaving}
                />
              </PageHeader.BaseActions>
            )}
          </PageHeader>
        }
        contentClassName="settings"
      >
        <NotificationRow />
        <Row>
          {!canEditServerConfiguration() && (
            <Notification
              severity="caution"
              title="Restricted permissions"
              titleElement="h2"
            >
              You do not have permission to view or edit server settings
            </Notification>
          )}
          {canEditServerConfiguration() && isYaml && (
            <>
              <YamlForm
                key={`yaml-form-${yamlVersion}`}
                yaml={yaml ?? settingsToYaml(settings?.config ?? {})}
                setYaml={editYaml}
              />
              {isOpen && (
                <Portal>
                  <YamlConfirmation
                    onConfirm={toggleYaml}
                    close={closePortal}
                  />
                </Portal>
              )}
              <FormFooterLayout>
                <Button
                  appearance="base"
                  disabled={yaml === undefined || isSaving}
                  onClick={resetYaml}
                >
                  Cancel
                </Button>
                <ActionButton
                  appearance="positive"
                  loading={isSaving}
                  disabled={yaml === undefined || isSaving}
                  onClick={saveYaml}
                >
                  Save changes
                </ActionButton>
              </FormFooterLayout>
            </>
          )}
          {canEditServerConfiguration() && !isYaml && (
            <ScrollableTable
              dependencies={[notify.notification, rows]}
              tableId="settings-table"
              belowIds={["status-bar"]}
            >
              <MainTable
                id="settings-table"
                headers={headers}
                rows={rows}
                emptyStateMsg="No data to display"
              />
            </ScrollableTable>
          )}
        </Row>
      </CustomLayout>
    </>
  );
};

export default Settings;
