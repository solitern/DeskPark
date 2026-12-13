/**
 * 安卓 App 冒烟测试：在已启动的模拟器 / 真机上安装 APK，通过 WebView 调试接口实际操作一遍。
 * 用法：npm run build && node apps/web/scripts/app-smoke.mjs <apk> [截图目录]
 * 需要 adb，以及 debug 版 APK（只有 debug 版开放 WebView 调试）。
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const [apk, shots = 'smoke'] = process.argv.slice(2);
const APP = 'io.github.solitern.deskpark';
// 模拟器里 10.0.2.2 就是运行模拟器的这台电脑
const SERVER = process.env.SMOKE_SERVER ?? '10.0.2.2:8787';
const root = fileURLToPath(new URL('../../../', import.meta.url));
mkdirSync(shots, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { maxBuffer: 64 << 20, timeout: 180_000 });
const sh = (...args) =>
  adb('shell', ...args)
    .toString()
    .trim();

async function until(what, fn, ms = 30_000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    if (Date.now() > end) throw new Error(`超时：${what}${last ? `（${last.message}）` : ''}`);
    await sleep(400);
  }
}

/** 给一个可能永远不返回的操作加上时限 */
const within = (ms, what, promise) => {
  let timer;
  const limit = new Promise((_, rej) => {
    timer = setTimeout(() => rej(new Error(`${what}超时`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
};

/** 连到 App 里 WebView 的调试接口 */
async function connect() {
  const page = await until('WebView 页面', async () => {
    // App 刚重启时可能还查到旧进程，所以每次都重新查
    const pid = sh('pidof', APP);
    adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
    const res = await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(5000) });
    const list = await res.json();
    return list.find((p) => p.type === 'page' && p.url.startsWith('http://localhost'));
  });
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const waiting = new Map();
  const conn = { ws, waiting, id: 0 };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.res(m);
    waiting.delete(m.id);
  };
  try {
    await within(
      10_000,
      '连接调试接口',
      new Promise((res, rej) => {
        ws.onopen = res;
        ws.onerror = ws.onclose = () => rej(new Error('调试接口连接失败'));
      }),
    );
  } catch (e) {
    ws.close();
    throw e;
  }
  ws.onclose = () => {
    for (const w of waiting.values()) w.rej(new Error('调试接口断开'));
    waiting.clear();
  };
  return conn;
}

/** 返回在 App 页面里执行脚本的函数；连接断开或没有回应时报错，下次调用会重新连接 */
function attach() {
  let conn = null;
  return async (expression) => {
    conn ??= await connect();
    const { ws, waiting } = conn;
    let m;
    try {
      if (ws.readyState !== WebSocket.OPEN) throw new Error('调试接口断开');
      m = await within(
        30_000,
        '执行脚本',
        new Promise((res, rej) => {
          const id = ++conn.id;
          waiting.set(id, { res, rej });
          ws.send(
            JSON.stringify({
              id,
              method: 'Runtime.evaluate',
              params: { expression, awaitPromise: true, returnByValue: true, userGesture: true },
            }),
          );
        }),
      );
    } catch (e) {
      conn = null;
      ws.close();
      throw e;
    }
    if (m.error) throw new Error(m.error.message);
    if (m.result?.exceptionDetails)
      throw new Error(m.result.exceptionDetails.exception?.description ?? '脚本出错');
    return m.result?.result?.value;
  };
}

const screencap = (name) =>
  writeFileSync(`${shots}/${name}.png`, adb('exec-out', 'screencap', '-p'));
const step = (s) => console.log(`✓ ${s}`);

const server = spawn('node', ['apps/server/dist/main.js'], {
  cwd: root,
  env: { ...process.env, PORT: '8787' },
  stdio: 'inherit',
});

try {
  adb('install', '-r', apk);
  sh('pm', 'clear', APP);
  // 第一次全屏时系统会弹出提示并吃掉返回键，这里当作已经看过
  sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  // 模拟器慢，桌面等系统程序可能弹出「没有响应」，同样会吃掉返回键；关掉后没响应的程序直接被结束
  sh('settings', 'put', 'global', 'hide_error_dialogs', '1');
  // 手机本身竖着拿、关掉自动旋转，进牌桌时仍应转成横屏；打开软键盘以便检查输入框
  sh('settings', 'put', 'system', 'accelerometer_rotation', '0');
  sh('settings', 'put', 'system', 'user_rotation', '0');
  sh('settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1');
  sh('logcat', '-c');
  sh('am', 'start', '-n', `${APP}/.MainActivity`);
  const js = attach();
  const text = () => js('document.body.innerText');
  const click = (label, scope = 'document') =>
    until(`按钮「${label}」`, () =>
      js(`(() => {
        const b = [...${scope}.querySelectorAll('button')].find(
          (x) => !x.disabled && (x.innerText.trim() === ${JSON.stringify(label)} || x.ariaLabel === ${JSON.stringify(label)}));
        b?.click();
        return !!b;
      })()`),
    );
  const see = (re, ms) => until(`出现 ${re}`, async () => re.test(await text()), ms);
  const hash = () => js('location.hash');
  const landscape = (what) => until(`${what}横屏`, () => js('innerWidth > innerHeight'));
  const portrait = (what) => until(`${what}竖屏`, () => js('innerWidth < innerHeight'));
  const back = () => sh('input', 'keyevent', 'KEYCODE_BACK');
  const tile = (name) =>
    `[...document.querySelectorAll('.gtile')].find((x) => x.querySelector('h3').innerText === ${JSON.stringify(name)})`;

  // 模拟器很慢：等页面真正画出来再截图
  const shot = async (name) => {
    await js('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await sleep(3000);
    screencap(name);
  };

  await see(/还没填联机服务器/, 60_000);
  await portrait('大厅');
  await shot('1-home');
  step('打开 App，识别为安卓版');

  // 单人：四川麻将能开局，牌桌全屏，返回键要按两次
  await click('单人', tile('四川麻将'));
  await click('开始游戏');
  await until('手牌', () => js(`document.querySelectorAll('.sc-handtile').length >= 13`));
  await landscape('牌桌');
  await shot('2-local');
  step('单人四川麻将开局，牌桌转成横屏');
  back();
  await see(/再按一次返回大厅/);
  if (!/play/.test(await hash())) throw new Error('按一次返回就离开了牌桌');
  back();
  await until('回到大厅', async () => !/play/.test(await hash()));
  await portrait('回到大厅后');
  step('牌桌里连按两次返回键回到大厅，转回竖屏');

  // 联机：没填服务器时先要求填写；填错有提示；填对后接着建房
  await click('联机', tile('四川麻将'));
  await see(/连接并保存/);
  const fill = (value) =>
    js(`(() => {
      const el = document.querySelector('.server-form input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
  // 弹出键盘后输入框不能被挡住
  await js(`document.querySelector('.server-form input').focus()`);
  await shot('3-keyboard');
  if (
    !(await js(`(() => {
      const r = document.querySelector('.server-form input').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= visualViewport.height;
    })()`))
  )
    throw new Error('键盘挡住了服务器地址输入框');
  await fill('10.0.2.2:9');
  await click('连接并保存');
  await see(/连不上|连接超时/);
  await shot('4-server-error');
  step('服务器地址填错时有提示');
  await fill(SERVER);
  await click('连接并保存');
  await click('创建房间');
  await until('进入房间', async () => /^#\/room\/[0-9A-Z]{4}$/.test(await hash()));
  await see(/等待开局/);
  await portrait('房间');
  await shot('5-room');
  step(`连上 ${SERVER} 并创建房间`);

  await click('开始对局');
  await until('联机手牌', () => js(`document.querySelectorAll('.sc-handtile').length >= 13`));
  await landscape('联机牌桌');
  await shot('6-online');
  step('联机开局，牌桌转成横屏');
  back();
  await see(/离开对局？/);
  back();
  await until('关闭确认框', async () => !/离开对局？/.test(await text()));
  step('联机对局按返回键先确认，再按关闭确认框');

  // 重启后地址还在
  sh('am', 'force-stop', APP);
  sh('am', 'start', '-n', `${APP}/.MainActivity`);
  const js2 = attach();
  await until('记住服务器地址', async () =>
    (await js2('document.body.innerText')).includes(`服务器 ${SERVER}`),
  );
  step('重启后仍记得服务器地址');

  // 屏幕方向可以改成跟随手机：手机横过来大厅也横过来；改回来又是竖屏
  const press = (label) =>
    until(`按钮「${label}」`, () =>
      js2(`(() => {
        const b = [...document.querySelectorAll('button')].find(
          (x) => x.innerText.trim() === ${JSON.stringify(label)} || x.ariaLabel === ${JSON.stringify(label)});
        b?.click();
        return !!b;
      })()`),
    );
  await press('设置');
  await press('跟随手机');
  await press('关闭');
  // 开机后系统可能又打开了自动旋转，那样会按传感器（竖着）来，先确认关掉
  console.log(`  自动旋转 = ${sh('settings', 'get', 'system', 'accelerometer_rotation')}`);
  sh('settings', 'put', 'system', 'accelerometer_rotation', '0');
  sh('settings', 'put', 'system', 'user_rotation', '1');
  await until('大厅跟着手机横过来', () => js2('innerWidth > innerHeight'));
  await sleep(3000);
  screencap('7-home-landscape');
  await press('设置');
  await press('牌桌横屏');
  await until('大厅变回竖屏', () => js2('innerWidth < innerHeight'));
  await press('关闭');
  step('屏幕方向可以在设置里切换');

  // 大厅按返回：退到后台
  back();
  await until(
    '退到后台',
    () => !sh('dumpsys', 'activity', 'activities').match(/ResumedActivity.*deskpark/),
  );
  if (!sh('pidof', APP)) throw new Error('App 被结束了');
  step('大厅里按返回键退到后台');
} catch (e) {
  try {
    screencap('failure');
    writeFileSync(`${shots}/logcat.txt`, adb('logcat', '-d'));
    writeFileSync(`${shots}/window.txt`, adb('shell', 'dumpsys', 'window', 'displays'));
  } catch {
    /* 模拟器已经不在了 */
  }
  console.error(`✗ ${e.message}`);
  process.exitCode = 1;
} finally {
  server.kill();
}
process.exit();
