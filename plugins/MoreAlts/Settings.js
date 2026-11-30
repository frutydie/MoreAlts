import { React, ReactNative } from "@vendetta/metro/common";
import { storage } from "@vendetta/plugin";
import { useProxy } from "@vendetta/storage";
import { showConfirmationAlert } from "@vendetta/ui/alerts";
import { showToast } from "@vendetta/ui/toasts";
import { clipboard } from "@vendetta/metro/common";
import { findByProps, findByStoreName } from "@vendetta/metro";
import { Forms } from "@vendetta/ui/components";
import { getAssetIDByName } from "@vendetta/ui/assets";


import { addLog, getLogs, clearLogs } from "./Logger.js";
import { PasswordPrompt } from "./PassPrompt.js";
import { 
  exportAccounts, 
  importAccounts, 
  setExportPassword, 
  removeExportPassword,
  addAccountWithToken,
  addAccountWithCredentials,
  forceLogout
} from "./AccountActions.js";

const { FormSection, FormRow, FormText } = Forms;
const assetId = (...names) => names.map(name => getAssetIDByName(name)).find(Boolean) || getAssetIDByName("Check");
const eyeIcon = (...names) => names.map(name => getAssetIDByName(name)).find(Boolean);
const semanticIcon = (names, fallback) => {
  const source = names.map(name => getAssetIDByName(name)).find(Boolean);
  return source ? React.createElement(FormRow.Icon, { source }) : React.createElement(ReactNative.Text, { style: { width: 24, textAlign: "center", color: "#b5bac1", fontSize: 20, fontWeight: "600" } }, fallback);
};

function PasswordInput({ value, onChangeText, placeholder, visible, onToggle, inputKey, marginHorizontal = 16 }) {
  return React.createElement(ReactNative.View, { style: { marginHorizontal, marginBottom: 8, position: "relative" } }, [
    React.createElement(ReactNative.TextInput, {
      key: `${inputKey}-input-${visible ? "shown" : "hidden"}`, placeholder, placeholderTextColor: "#72767d", value, onChangeText,
      secureTextEntry: !visible,
      style: { color: "#f2f3f5", backgroundColor: "rgba(79,84,92,0.35)", padding: 12, paddingRight: 48, borderRadius: 8 }
    }),
    React.createElement(ReactNative.TouchableOpacity, {
      key: `${inputKey}-toggle`, onPress: onToggle, accessibilityLabel: visible ? "Hide password" : "Show password",
      style: { position: "absolute", right: 8, top: 0, bottom: 0, width: 40, alignItems: "center", justifyContent: "center" }
    }, eyeIcon(...(visible ? ["ic_eye_closed_24px", "ic_eye_off_24px", "ic_eye_slash_24px", "ic_eye_off"] : ["ic_eye_24px", "ic_eye_open_24px", "ic_eye"]))
      ? React.createElement(FormRow.Icon, { source: eyeIcon(...(visible ? ["ic_eye_closed_24px", "ic_eye_off_24px", "ic_eye_slash_24px", "ic_eye_off"] : ["ic_eye_24px", "ic_eye_open_24px", "ic_eye"])) })
      : React.createElement(ReactNative.Text, { style: { color: "#b5bac1", fontSize: 18 } }, visible ? "◉" : "◉̸")
    )
  ]);
}
const PARROT_EMPTY = "https://cdn.discordapp.com/embed/avatars/0.png";

const UserStore = findByStoreName("UserStore");
const TokenManager = findByProps("getToken");


if (!storage.accounts) storage.accounts = {};
if (!storage.accountOrder) storage.accountOrder = [];
if (!storage.settings) {
  storage.settings = {
    enableCLI: true,
    confirmBeforeDelete: true,
    enableUnsafeFeatures: false,
    addToSidebar: true,
    enableNativeSwitcher: true
  };
} else {
  
  if (storage.settings.enableUnsafeFeatures === undefined) {
    storage.settings.enableUnsafeFeatures = false;
  }
  if (storage.settings.enableCLI === undefined) {
    storage.settings.enableCLI = storage.settings.showAccountNames !== false;
  }
  if (storage.settings.confirmBeforeDelete === undefined) {
    storage.settings.confirmBeforeDelete = true;
  }
  if (storage.settings.addToSidebar === undefined) {
    storage.settings.addToSidebar = true;
  }
  if (storage.settings.enableNativeSwitcher === undefined) {
    storage.settings.enableNativeSwitcher = true;
  }

  if (storage.settings.showAccountNames !== undefined) {
    delete storage.settings.showAccountNames;
  }
}

addLog('info', 'AccountSwitcher plugin initialized', { 
  accountsCount: Object.keys(storage.accounts).length,
  cliEnabled: storage.settings.enableCLI,
  unsafeFeaturesEnabled: storage.settings.enableUnsafeFeatures 
});

function SettingsPage({ onBack }) {
  useProxy(storage);

  const [newToken, setNewToken] = React.useState("");
  const [isAdding, setIsAdding] = React.useState(false);
  const [importText, setImportText] = React.useState("");
  const [showPasswordDialog, setShowPasswordDialog] = React.useState(null);
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);

  const updateSetting = (key, value) => {
    storage.settings = { ...storage.settings, [key]: value };
    addLog("info", `Setting updated: ${key}`, { newValue: value });
  };

  const copyLogs = () => {
    const logsText = getLogs().map(log => `[${log.timestamp}] ${log.type.toUpperCase()}: ${log.message}${log.data ? " | Data: " + JSON.stringify(log.data) : ""}`).join("\\n");
    clipboard.setString(logsText);
    showToast(`Copied ${getLogs().length} log entries to clipboard`, 0);
  };

  const enableUnsafeFeatures = (value) => {
    if (!value) return updateSetting("enableUnsafeFeatures", false);
    showConfirmationAlert({
      title: "Enable Unsafe Features",
      content: "These features expose token operations and detailed logs. Only enable them if you understand the security risk.",
      confirmText: "Enable",
      cancelText: "Cancel",
      confirmColor: "brand",
      onConfirm: () => updateSetting("enableUnsafeFeatures", true)
    });
  };

  if (showPasswordDialog) {
    return React.createElement(PasswordPrompt, {
      dialogInfo: showPasswordDialog,
      onCancel: () => setShowPasswordDialog(null),
      onSuccess: () => { const callback = showPasswordDialog.callback; setShowPasswordDialog(null); callback(); },
      storage
    });
  }

  const switchRow = (key, label, subLabel, value, onValueChange, icon) => React.createElement(FormRow, {
    key, label, subLabel,
    leading: React.createElement(FormRow.Icon, { source: assetId(icon + "_24px", icon, "ic_settings_24px", "ic_settings") }),
    trailing: React.createElement(ReactNative.Switch, { value, onValueChange, trackColor: { true: "#5865f2" } })
  });

  return React.createElement(ReactNative.ScrollView, { style: { flex: 1 }, contentContainerStyle: { paddingBottom: 32 } }, [
    React.createElement(FormSection, { key: "back", title: "SETTINGS" }, [
      React.createElement(FormRow, { key: "back-row", label: "Back to Account Switcher", leading: semanticIcon(["ic_arrow_left_24px", "ic_back_24px", "ic_chevron_left_24px", "ic_arrow_back_24px"], "‹"), trailing: React.createElement(FormRow.Arrow), onPress: onBack })
    ]),
    React.createElement(FormSection, { key: "backup", title: "BACKUP & RESTORE" }, [
      React.createElement(FormRow, { key: "export", label: "Export accounts to clipboard", leading: semanticIcon(["ic_upload_24px", "ic_export_24px", "ic_copy_24px", "ic_copy", "ic_clipboard_24px", "ic_clipboard"], "⇧"), trailing: React.createElement(FormRow.Arrow), onPress: () => exportAccounts(storage, setShowPasswordDialog) }),
      React.createElement(ReactNative.TextInput, { key: "import-input", placeholder: "Paste exported account data here", placeholderTextColor: "#72767d", value: importText, onChangeText: setImportText, multiline: true, style: { marginHorizontal: 16, marginBottom: 8, color: "#f2f3f5", backgroundColor: "rgba(79,84,92,0.35)", padding: 12, borderRadius: 8, minHeight: 72 } }),
      React.createElement(FormRow, { key: "import", label: "Import accounts", leading: React.createElement(FormRow.Icon, { source: assetId("ic_download_24px", "ic_import_24px", "ic_add_24px") }), trailing: React.createElement(FormRow.Arrow), onPress: () => importAccounts(storage, setShowPasswordDialog, importText) }),
      React.createElement(FormRow, { key: "logout", label: "Force logout", subLabel: "Log out of the active Discord account", leading: semanticIcon(["ic_logout_24px", "ic_logout", "ic_sign_out_24px", "ic_signout_24px", "ic_exit_to_app_24px"], "↪"), trailing: React.createElement(FormRow.Arrow), onPress: forceLogout })
    ]),
    React.createElement(FormSection, { key: "password", title: "EXPORT PASSWORD PROTECTION" }, [
      React.createElement(FormText, { key: "password-help", style: { paddingHorizontal: 16, paddingBottom: 8 } }, "Protect exported account data with a password."),
      React.createElement(PasswordInput, { inputKey: "new-password", placeholder: "New password", value: newPassword, onChangeText: setNewPassword, visible: showNewPassword, onToggle: () => setShowNewPassword(value => !value) }),
      React.createElement(PasswordInput, { inputKey: "confirm-password", placeholder: "Confirm password", value: confirmPassword, onChangeText: setConfirmPassword, visible: showConfirmPassword, onToggle: () => setShowConfirmPassword(value => !value) }),
      React.createElement(FormRow, { key: "set-password", label: "Set export password", leading: React.createElement(FormRow.Icon, { source: assetId("ic_lock_24px", "ic_lock") }), trailing: React.createElement(FormRow.Arrow), onPress: () => setExportPassword(storage, newPassword, confirmPassword, setNewPassword, setConfirmPassword) }),
      storage.settings.exportPasswordHash && React.createElement(FormRow, { key: "remove-password", label: "Remove export password", leading: React.createElement(FormRow.Icon, { source: assetId("ic_delete_24px", "ic_delete") }), trailing: React.createElement(FormRow.Arrow), onPress: () => removeExportPassword(storage) })
    ]),
    React.createElement(FormSection, { key: "general", title: "GENERAL" }, [
      switchRow("cli", "Enable CLI interface", "Show account names in the switcher", storage.settings.enableCLI, value => updateSetting("enableCLI", value), "ic_terminal"),
      switchRow("sidebar", "Add to Settings sidebar", "Show Account Switcher in Revenge settings", storage.settings.addToSidebar, value => updateSetting("addToSidebar", value), "ic_settings"),
      switchRow("native", "Enable native multi-account switcher", "Restart Revenge after changing this", storage.settings.enableNativeSwitcher, value => { updateSetting("enableNativeSwitcher", value); showToast("Restart app to apply", 0); }, "ic_switch"),
      switchRow("confirm", "Confirm before deleting", "Ask before removing an account", storage.settings.confirmBeforeDelete, value => updateSetting("confirmBeforeDelete", value), "ic_warning")
    ]),
    React.createElement(FormSection, { key: "unsafe", title: "UNSAFE FEATURES" }, [
      switchRow("unsafe", "Enable unsafe features", "Token operations and detailed logging", storage.settings.enableUnsafeFeatures, enableUnsafeFeatures, "ic_warning"),
      storage.settings.enableUnsafeFeatures && React.createElement(FormRow, { key: "copy-logs", label: `Copy logs (${getLogs().length})`, leading: React.createElement(FormRow.Icon, { source: assetId("ic_copy_24px", "ic_copy") }), trailing: React.createElement(FormRow.Arrow), onPress: copyLogs }),
      storage.settings.enableUnsafeFeatures && React.createElement(FormRow, { key: "clear-logs", label: "Clear logs", leading: React.createElement(FormRow.Icon, { source: assetId("ic_delete_24px", "ic_delete") }), trailing: React.createElement(FormRow.Arrow), onPress: clearLogs }),
      storage.settings.enableUnsafeFeatures && React.createElement(ReactNative.TextInput, { key: "token", placeholder: "Paste account token", placeholderTextColor: "#72767d", value: newToken, onChangeText: setNewToken, secureTextEntry: true, style: { marginHorizontal: 16, marginBottom: 8, color: "#f2f3f5", backgroundColor: "rgba(79,84,92,0.35)", padding: 12, borderRadius: 8 } }),
      storage.settings.enableUnsafeFeatures && React.createElement(FormRow, { key: "add-token", label: isAdding ? "Adding..." : "Add account via token", leading: React.createElement(FormRow.Icon, { source: assetId("ic_key_24px", "ic_key", "ic_add_24px") }), trailing: React.createElement(FormRow.Arrow), onPress: () => addAccountWithToken(storage, newToken, setNewToken, setIsAdding) })
    ])
  ]);
}

export default function AccountsManager(props) {
  useProxy(storage);

  const [showSettings, setShowSettings] = React.useState(false);
  const [switchingTo, setSwitchingTo] = React.useState(null);
  const [showAddDialog, setShowAddDialog] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showAccountPassword, setShowAccountPassword] = React.useState(false);
  const [isAddingDynamic, setIsAddingDynamic] = React.useState(false);

  const currentUserId = UserStore.getCurrentUser()?.id;

  const removeAccount = (accountId) => {
    const account = storage.accounts[accountId];
    if (!account) return;
    
    const isCurrent = accountId === currentUserId;
    const accountName = account.username;
    addLog('info', 'Attempting to remove account', { username: accountName, isCurrent });

    const deleteFromStorage = () => {
      delete storage.accounts[accountId];
      storage.accountOrder = storage.accountOrder.filter(id => id !== accountId);
    };

    const removeFromSwitcherOnly = () => {
      deleteFromStorage();
      addLog('info', 'Account removed from switcher only', { username: accountName });
      showToast(`Account ${accountName} removed from switcher`, 0);
    };

    const logoutAndDelete = async () => {
      try {
        addLog('info', 'Starting account removal and logout', { username: accountName });
        const currentToken = TokenManager.getToken();
        
        await findByProps("login", "logout", "switchAccountToken").switchAccountToken(account.token);
        addLog('debug', 'Switched to account for logout');
        
        await findByProps("login", "logout").logout();
        addLog('debug', 'Account logged out from Discord');
        
        setTimeout(async () => {
          try {
            await findByProps("login", "logout", "switchAccountToken").switchAccountToken(currentToken);
            addLog('debug', 'Switched back to original account');
          } catch (e) {
            addLog('warn', 'Could not switch back to original account', { error: e.message });
          }
        }, 100);
      } catch (e) {
        addLog('error', 'Failed to logout account from Discord', { error: e.message });
        showToast("Failed to logout, but removed from switcher", 1);
      }
      
      deleteFromStorage();
      addLog('info', 'Account removed and logged out', { username: accountName });
      showToast(`Account ${accountName} removed and logged out`, 0);
    };

    if (storage.settings.confirmBeforeDelete) {
      ReactNative.Alert.alert(
        isCurrent ? "Remove Current Account" : "Remove Account",
        isCurrent 
          ? "Do you want to remove the current account from the switcher? (To logout, use Force Logout in settings)" 
          : `What do you want to do with ${accountName}?`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete from switcher only", onPress: removeFromSwitcherOnly },
          !isCurrent && { text: "Delete and logout", onPress: logoutAndDelete },
        ].filter(Boolean)
      );
    } else {
      if (isCurrent) {
        removeFromSwitcherOnly();
      } else {
        logoutAndDelete();
      }
    }
  };

  const switchToAccount = async (accountId) => {
    const account = storage.accounts[accountId];
    if (!account) return;
    setSwitchingTo(accountId);
    
    addLog('info', 'Starting account switch', { username: account.username });
    
    try {
      showToast(`Switching to ${account.username}...`, 0);
      await findByProps("login", "logout", "switchAccountToken").switchAccountToken(account.token);
      addLog('info', 'Account switch successful', { username: account.username });
      showToast(`Switched to ${account.username}!`, 0);
    } catch (e) {
      addLog('error', 'Account switch failed', { username: account.username, error: e.message });
      console.error("Switch error:", e);
      showToast(`Failed to switch: ${e.message}`, 1);
    }
    setSwitchingTo(null);
  };

  const copyToken = (accountId) => {
    if (!storage.settings.enableUnsafeFeatures) return;
    const account = storage.accounts[accountId];
    if (!account) return;
    
    clipboard.setString(account.token);
    addLog('info', 'Token copied to clipboard', { username: account.username });
    showToast(`Token for ${account.username} copied`, 0);
  };

  const addCurrentAccount = async () => {
    setIsAddingDynamic(true);
    addLog('info', 'Adding current account');
    
    try {
      const token = TokenManager.getToken();
      const currentUser = UserStore.getCurrentUser();
      
      if (!currentUser || storage.accounts[currentUser.id]) {
        const message = storage.accounts[currentUser.id] ? "Current account already saved" : "Failed to get current user";
        addLog('warn', message, { userId: currentUser?.id });
        showToast(message, 1);
        setIsAddingDynamic(false);
        return;
      }

      const newAccount = {
        id: currentUser.id,
        username: currentUser.username,
        discriminator: currentUser.discriminator,
        avatar: currentUser.avatar,
        displayName: currentUser.globalName || currentUser.username,
        token: token,
        addedAt: Date.now()
      };

      storage.accounts[currentUser.id] = newAccount;
      if (!storage.accountOrder.includes(currentUser.id)) {
        storage.accountOrder.push(currentUser.id);
      }

      setShowAddDialog(false);
      addLog('info', 'Current account added successfully', { username: currentUser.username });
      showToast(`Current account ${currentUser.username} added!`, 0);
    } catch (e) {
      addLog('error', 'Failed to add current account', { error: e.message });
      console.error("Add current account error:", e);
      showToast("Failed to add current account", 1);
    }
    setIsAddingDynamic(false);
  };

  const addAccountWithCredentialsHandler = async () => {
    await addAccountWithCredentials(storage, email, password, setEmail, setPassword, setShowAddDialog, setIsAddingDynamic);
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    });
  };

  const orderedAccounts = storage.accountOrder
    .filter(id => storage.accounts[id])
    .map(id => storage.accounts[id]);

  if (showSettings) {
    return React.createElement(SettingsPage, {
      onBack: () => setShowSettings(false)
    });
  }

  if (showAddDialog) {
    return React.createElement(ReactNative.ScrollView, {
      style: { flex: 1 },
      contentContainerStyle: { paddingBottom: 32 }
    }, [
      React.createElement(FormSection, { key: "add-intro", title: "ADD ACCOUNT" }, [
        React.createElement(FormText, { key: "help", style: { paddingHorizontal: 16, paddingBottom: 8 } },
          "Sign in with another account or save the account currently active in Discord.")
      ]),
      React.createElement(FormSection, { key: "credentials", title: "SIGN IN" }, [
        React.createElement(ReactNative.View, { key: "fields", style: { paddingHorizontal: 16, paddingBottom: 8 } }, [
          React.createElement(ReactNative.TextInput, {
            key: "email-input", placeholder: "Email address", placeholderTextColor: "#72767d",
            value: email, onChangeText: setEmail, keyboardType: "email-address", autoCapitalize: "none",
            style: { color: "#f2f3f5", backgroundColor: "rgba(79,84,92,0.35)", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 8, marginBottom: 10 }
          }),
          React.createElement(PasswordInput, {
            inputKey: "account-password", placeholder: "Password", value: password, onChangeText: setPassword,
            visible: showAccountPassword, onToggle: () => setShowAccountPassword(value => !value), marginHorizontal: 0
          })
        ]),
        React.createElement(FormRow, {
          key: "login", label: isAddingDynamic ? "Adding account..." : "Add with email and password",
          leading: React.createElement(FormRow.Icon, { source: assetId("ic_login_24px", "ic_person_24px") }),
          onPress: addAccountWithCredentialsHandler, trailing: React.createElement(FormRow.Arrow)
        })
      ]),
      React.createElement(FormSection, { key: "current", title: "CURRENT ACCOUNT" }, [
        React.createElement(FormRow, {
          key: "add-current", label: isAddingDynamic ? "Adding account..." : "Add current account",
          subLabel: "Save the account currently signed in",
          leading: React.createElement(FormRow.Icon, { source: assetId("ic_add_24px", "ic_add") }),
          onPress: addCurrentAccount, trailing: React.createElement(FormRow.Arrow)
        })
      ])
    ]);
  }

  if (orderedAccounts.length === 0) {
    return React.createElement(ReactNative.View, { style: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 } }, [
      React.createElement(ReactNative.Image, { key: "parrot", source: { uri: PARROT_EMPTY }, style: { width: 190, height: 150, resizeMode: "contain", marginBottom: 12 } }),
      React.createElement(FormText, { key: "empty-text", style: { textAlign: "center", marginBottom: 18 } }, "Oops! Nothing to see here... yet"),
      React.createElement(ReactNative.TouchableOpacity, {
        key: "empty-add", onPress: () => setShowAddDialog(true),
        style: { backgroundColor: "#5865f2", borderRadius: 6, paddingVertical: 12, paddingHorizontal: 22, minWidth: 132, alignItems: "center" }
      }, React.createElement(FormText, { style: { color: "#ffffff" } }, "Add an account"))
    ]);
  }

  const accountRows = orderedAccounts.map((account, index) => {
    const isCurrent = account.id === currentUserId;
    const isSwitching = switchingTo === account.id;
    const displayName = account.displayName || account.username || "Discord account";
    const username = account.username || displayName;
    const avatarUrl = account.avatar
      ? `https://cdn.discordapp.com/avatars/${account.id}/${account.avatar}.png?size=64`
      : `https://cdn.discordapp.com/embed/avatars/${Number(account.id || 0) % 5}.png`;
    return React.createElement(FormRow, {
      key: account.id,
      label: displayName,
      subLabel: isSwitching ? "Switching..." : username,
      leading: React.createElement(ReactNative.Image, { source: { uri: avatarUrl }, style: { width: 40, height: 40, borderRadius: 20 } }),
      onPress: () => switchToAccount(account.id),
      trailing: isCurrent ? React.createElement(FormText, { style: { color: "#43b581" } }, "Current") : React.createElement(FormRow.Arrow)
    });
  });

  return React.createElement(ReactNative.ScrollView, { style: { flex: 1 }, contentContainerStyle: { paddingBottom: 32 } }, [
    React.createElement(FormSection, { key: "accounts", title: "SAVED ACCOUNTS (" + orderedAccounts.length + ")" }, accountRows),
    React.createElement(FormSection, { key: "actions", title: "ACTIONS" }, [
      React.createElement(FormRow, { key: "add", label: "Add Account", subLabel: "Save your current account or sign in with another", leading: React.createElement(FormRow.Icon, { source: assetId("ic_add_24px", "ic_add") }), trailing: React.createElement(FormRow.Arrow), onPress: () => setShowAddDialog(true) }),
      React.createElement(FormRow, { key: "settings", label: "Account Switcher Settings", subLabel: "Backup, privacy, and behavior", leading: React.createElement(FormRow.Icon, { source: assetId("ic_settings_24px", "ic_settings", "ic_settings_gear") }), trailing: React.createElement(FormRow.Arrow), onPress: () => setShowSettings(true) })
    ])
  ]);

}

export { addLog };
