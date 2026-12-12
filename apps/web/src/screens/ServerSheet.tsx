import { useState } from 'react';
import { Button, Sheet, toast } from '../components/ui';
import { online } from '../lib/online';
import { appServer, parseServer, serverStore, testServer } from '../lib/server';

/** App：填写联机服务器地址。先试连，通了才保存；连不上时也允许先存着 */
export function ServerSheet({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const [text, setText] = useState(() => appServer()?.label ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseServer(text);

  const save = () => {
    if (!parsed) return;
    if (parsed.ws !== appServer()?.ws) {
      // 换服务器：旧服务器上的房间和身份都不适用了
      online.disconnect();
      serverStore.set({ address: parsed.ws });
    }
    onClose();
    onSaved?.();
  };
  const submit = async () => {
    if (busy) return;
    if (!parsed) {
      setError('看不懂这个地址，填服务器的 IP 或域名，例如 192.168.1.5:8787');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await testServer(parsed.ws);
      toast('服务器连接成功');
      save();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="联机服务器"
      subtitle="填好友给你的服务器地址，大家连同一台才能进同一个房间"
      footer={
        <>
          {error && parsed && !busy && <Button onClick={save}>仍然保存</Button>}
          <Button variant="primary" onClick={submit} disabled={busy || !text.trim()}>
            {busy ? '正在连接…' : '连接并保存'}
          </Button>
        </>
      }
    >
      <form
        className="server-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="ai-input">
          <span>地址</span>
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            placeholder="192.168.1.5:8787"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
          />
        </label>
        {error && <p className="server-form__error">{error}</p>}
        <p className="field__note">
          {parsed && !parsed.secure
            ? `将连接 ${parsed.label}，没有加密，适合自己和朋友用`
            : parsed
              ? `将连接 ${parsed.label}，已加密`
              : '只填 IP 时默认端口是 8787'}
        </p>
      </form>
    </Sheet>
  );
}
