import { Button, Input, Space, Typography, message } from "antd";
import { useEffect, useState } from "react";
import {
  clearCookiesSettings,
  fetchCookiesSettings,
  saveCookiesSettings,
} from "../api/api-client";
import { clearCachedPlaylistMetadata } from "../utils/playlist-session-cache";

const { Text, Title } = Typography;

interface SettingsScreenProps {
  onPlaylistCacheClear: () => void;
}

export const SettingsScreen = ({ onPlaylistCacheClear }: SettingsScreenProps) => {
  const [cookiesText, setCookiesText] = useState("");
  const [configured, setConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [messageApi, messageContext] = message.useMessage();

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await fetchCookiesSettings();
        setConfigured(settings.configured);
      } catch (error) {
        messageApi.error(
          error instanceof Error ? error.message : "Failed to load settings",
        );
      } finally {
        setIsLoading(false);
      }
    };

    void loadSettings();
  }, [messageApi]);

  const handleSave = async () => {
    if (!cookiesText.trim()) {
      messageApi.warning("Paste Netscape-format cookie text before saving");
      return;
    }

    try {
      setIsSaving(true);
      const settings = await saveCookiesSettings(cookiesText);
      setConfigured(settings.configured);
      setCookiesText("");
      messageApi.success("Cookies saved locally");
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Failed to save cookies",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    try {
      const settings = await clearCookiesSettings();
      setConfigured(settings.configured);
      setCookiesText("");
      messageApi.success("Saved cookies cleared");
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Failed to clear cookies",
      );
    }
  };

  const handleClearPlaylistCache = () => {
    clearCachedPlaylistMetadata();
    onPlaylistCacheClear();
  };

  return (
    <section className="settings-screen">
      {messageContext}
      <div className="settings-panel">
        <Title level={3}>YouTube Cookies</Title>
        <Text type="secondary">
          Paste Netscape cookies.txt data to use it for metadata and downloads.
        </Text>
        <Text type={configured ? "success" : "secondary"} className="u-block u-mt-md">
          {isLoading
            ? "Checking saved cookies..."
            : configured
              ? "Cookies are saved locally"
              : "No cookies are saved"}
        </Text>
        <Input.TextArea
          aria-label="Netscape cookie text"
          autoComplete="off"
          className="u-mt-md"
          placeholder="# Netscape HTTP Cookie File"
          rows={12}
          spellCheck={false}
          value={cookiesText}
          onChange={(event) => setCookiesText(event.target.value)}
        />
        <Space className="u-mt-md" wrap>
          <Button type="primary" loading={isSaving} onClick={() => void handleSave()}>
            Save Cookies
          </Button>
          <Button danger disabled={!configured} onClick={() => void handleClear()}>
            Clear Saved Cookies
          </Button>
        </Space>

        <Title level={3} className="u-mt-lg">Playlist Cache</Title>
        <Text type="secondary">
          Cached playlist metadata avoids fetching the same playlist again.
        </Text>
        <div className="u-mt-md">
          <Button danger onClick={handleClearPlaylistCache}>
            Clear Cached Playlists
          </Button>
        </div>
      </div>
    </section>
  );
};
