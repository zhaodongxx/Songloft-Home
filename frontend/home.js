"use strict";
const $ = (s) => document.querySelector(s),
  view = $("#view"),
  modal = $("#modal"),
  nav = $("nav"),
  device = $("#device");
const paths = [
  "M4 10L12 3l8 7v11h-6v-7h-4v7H4Z",
  "M4 4v16M9 4v16M14 4l6 16",
  "M10 3l2.5 6L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-3ZM19 2v5m-2-2.5h5",
  "M4 6h5m4 0h7M4 17h10m4 0h2M9 4v5h4V4zM14 15v5h4v-5Z",
  "M7 4l12 8-12 8Z",
  "M8 5v14m8-14v14",
  "M5 4v16M19 5 7 12l12 7Z",
  "M19 4v16M5 5l12 7-12 7Z",
  "M4 9h4l5-5v16l-5-5H4zM17 8q4 4 0 8M20 5q6 7 0 14",
  "M5 5h14v14H5Z",
  "M9 17V5l11-2v12M9 17a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3",
  "M12 17V3m-6 6 6-6 6 6M4 16v5h16v-5",
];
const ic = (i) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[i] +
  '"/></svg>';
const e = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const btn = (a, t, c = "", title = "") =>
  '<button type="button" data-a="' +
  e(a) +
  '" class="' +
  c +
  '" ' +
  (title ? 'aria-label="' + title + '"' : "") +
  ">" +
  t +
  "</button>";
const row = (a, t, d = "", r = "›") =>
  btn(a, "<div>" + t + "<small>" + d + "</small></div>" + r, "row");
const options = (a, v) =>
  a
    .map(
      ([k, t]) =>
        '<option value="' +
        e(k) +
        '" ' +
        (k == v ? "selected" : "") +
        ">" +
        e(t) +
        "</option>",
    )
    .join("");
let D,
  T,
  P = {},
  page = 0,
  playlist = 0,
  offset = 0,
  keyword = "",
  tracks = [],
  notice,
  rev = 0,
  loading = false,
  timer = {},
  lastChat = "",
  chatText = "",
  activeUpload = false;
const names = ["首页", "内容库", "AI 伙伴", "设置"];
function toast(t) {
  let el = $("#toast");
  (modal.open ? modal : document.body).append(el);
  el.textContent = t;
  el.hidden = false;
  clearTimeout(notice);
  notice = setTimeout(() => (el.hidden = true), 3800);
}
function close() {
  document.body.append($("#toast"));
  modal.close();
}
function pop(t, h) {
  close();
  modal.innerHTML =
    '<div class="bar"><h2>' +
    t +
    "</h2>" +
    btn("close", "返回", "quiet") +
    '</div><div class="stack">' +
    h +
    "</div>";
  let save = modal.querySelector(
    ".stack > button.primary[data-a^=save],.stack > button.primary[data-a^=reword]",
  );
  if (save) {
    save.textContent = "保存";
    modal.querySelector(".bar").append(save);
  }
  modal.showModal();
  modal.querySelector(".stack").scrollTop = 0;
  modal.querySelector("[data-a=close]").focus({ preventScroll: true });
}
modal.onclose = () => document.body.append($("#toast"));
async function api(path, body = {}, blob) {
  const res = await fetch("api/" + path, {
    method: "POST",
    headers: {
      "X-Home": "1",
      "Content-Type": blob ? "application/octet-stream" : "application/json",
    },
    body: blob || JSON.stringify(body),
  });
  const r = await res.json().catch(() => ({ error: "请求失败，请检查网络" }));
  if (res.status === 401 && path !== "login") {
    login();
    throw Error("请登录 Songloft");
  }
  if (!res.ok || r?.error) throw Error(r?.error || "操作失败");
  return r;
}
function login() {
  document.body.classList.remove("libraryOnly");
  D = T = null;
  close();
  nav.hidden = device.hidden = true;
  view.innerHTML =
    '<form class="card login"><img src="mark.svg" alt=""><h1>欢迎回家</h1><p>输入部署时指定的 Songloft 账号密码</p><div class="stack"><label>密码<input required id="pass" type="password" autocomplete="current-password"></label><button class="primary">进入家庭音箱</button></div></form>';
  $("form").onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      await api("login", { password: $("#pass").value });
      await init();
    } catch (x) {
      toast(x.message);
    }
  };
}
function setup(step = 1) {
  close();
  nav.hidden = device.hidden = true;
  document.body.classList.remove("libraryOnly");
  const card = (title, body) => {
    view.innerHTML = '<section class="card welcome"><small>初次设置 · ' + step +
      ' / 3</small><progress max="3" value="' + step + '"></progress><h1>' +
      title + '</h1>' + body + btn("later", "稍后在设置中继续", "quiet") + '</section>';
    window.scrollTo(0, 0);
  };
  if (step === 1) {
    const list = D.devices.map((d,i) => row("pickSpeaker:"+i, e(d.name),
      "用这台音箱播放", d.device_id === T?.device_id ? "✓" : "›")).join("");
    const notice = ["loopback","empty"].includes(D.hostStatus) ?
      '<p>音箱还不能读取曲库。请在家庭音箱插件中设置音箱能访问的服务器地址，不能填 localhost。</p>' : "";
    card("选择家里的音箱", notice + (list || '<p>已连接曲库和插件。请在 Songloft 的插件管理中打开「家庭音箱」，登录小米账号，将音箱设为受管设备，再回到这里。</p>' +
      btn("checkSpeaker", "已绑定，重新检测", "primary")));
  } else if (step === 2) {
    card("让小爱听懂别名", '<p>已选中 ' + e(T.name) + '。启用后，所有受管音箱都会收到曲目索引、别名和角色设置。未匹配的请求交给小爱。</p>' +
      ((!D.listen || !D.voice) ? '<label><input id="listenSetup" type="checkbox"> 同时开启语音点播</label><small>插件会读取所有受管音箱的小爱对话。留空可仅使用手机控制。</small>' : '') +
      btn("syncSetup", D.publishing ? "重新同步" : "启用家庭模式并同步", "primary") +
      btn("setup", "上一步"));
  } else {
    card("试试第一本绘本", (D.listen && D.voice ?
      '<p>同步成功。去内容库上传音频，把别名设成「毛毛虫」，然后说“小爱同学，播放毛毛虫”。</p>' :
      '<p>已同步。可以用手机播放。要按别名点播，请在设置中重新进入初次设置，勾选语音点播。</p>') +
      btn("finish:1", "去内容库", "primary") +
      row("finish:2", "设置 AI 伙伴", "选填 · 需先在插件配置模型，可能产生费用"));
  }
}
async function init(forceSetup = false) {
  const d = await api("init");
  D = d;
  T =
    D.devices.find(
      (v) => v.device_id === (T?.device_id || localStorage.device),
    ) || D.devices[0];
  device.innerHTML = options(
    D.devices.map((x) => [x.device_id, x.name]),
    T?.device_id,
  );
  device.hidden = !T;
  if (forceSetup || (d.publishing === false && !localStorage.homeIntroduced))
    return setup();
  nav.hidden = false;
  await show(page);
  if (d.syncWarning) toast(d.syncWarning);
}
device.onchange = () => {
  T = D.devices.find((v) => v.device_id === device.value);
  localStorage.device = device.value;
  P = {};
  timer = {};
  show(page);
};
const modes = {
  family: "家庭协作",
  native: "小米原生",
  music: "仅家庭音频",
};
const routes = {
  native: "留给小米",
  music: "家庭音频",
  ai: "DeepSeek 问答",
  exit: "退出对话",
  enter: "开启三分钟对话",
  missing: "本地未找到，将提示",
};
const steps = {
  home_list: "按歌单播放",
  home_group: "播放匹配内容",
  home_artist: "播放歌手",
  home_song: "播放单曲",
  play_index: "跳转分集",
  next: "下一集",
  previous: "上一集",
  pause: "暂停",
  resume: "继续",
  stop: "停止",
  repeat: "重播",
  set_volume: "设置音量",
  sleep_timer: "定时停止",
  cancel_sleep_timer: "取消定时",
};
function voiceState() {
  const p = D.policies?.[T?.device_id];
  if (!D.listen) return "小爱对话监听已关闭";
  if (!p) return "分流状态无法读取";
  return (
    modes[p.mode] +
    (p.mode === "family" ? " · " + e(activeNames()) : "") +
    (!D.voice ? " · 口令关闭" : "")
  );
}
const family = (op, extra = {}) => api("family", { target: T, op, ...extra });
const modeHelp = {
  native:
    "插件不主动处理这台音箱的普通语音。全局监听仍可读取对话，需完全停用请关闭下方总开关。",
  music: "只处理家庭内容和明确的口令。普通问答由小米处理。",
  family:
    "家居、天气和时间留给小米。本地内容匹配后才播放。说出专属词或进入聊天模式才问 AI。",
};
async function voicePanel() {
  if (!T) throw Error("请先选择一台受管音箱");
  const data = await family("read"),
    p = data.policy;
  pop(
    "语音助手",
    '<div class="panelnote"><b>' +
      e(T.name) +
      "</b><small>" +
      e(voiceState()) +
      "</small></div>" +
      '<label>这台音箱的工作模式<select id="vmode">' +
      options(Object.entries(modes), p.mode) +
      '</select></label><small id="vhelp">' +
      modeHelp[p.mode] +
      "</small>" +
      row("tab2", "角色与唤醒词", e(activeNames())) +
      "<small>角色名可直接唤醒。三分钟内可以追问，说“退出对话”结束。</small>" +
      (data.until > Date.now() ? btn("endsession", "结束当前聊天") : "") +
      '<label class="linecheck"><input type="checkbox" id="vfuzzy" ' +
      (p.fuzzy ? "checked" : "") +
      ">自定义长口令允许多说一个字</label>" +
      '<label class="linecheck"><input type="checkbox" id="vrecord" ' +
      (p.record ? "checked" : "") +
      ">临时记录最近 24 条分流结果</label><small>仅保存在插件内存，关闭即清空本页记录。小米和插件原有历史独立管理。</small>" +
      btn("savepolicy", "保存这台音箱的设置", "primary") +
      '<div class="choices">' +
      btn("preview", "静默模拟") +
      btn("diagnose", "分流记录") +
      btn("commands", "自定义口令") +
      "</div>" +
      "<details><summary>全局服务 · " +
      (D.listen ? "监听中" : "监听关闭") +
      "</summary><small>口令执行 " +
      (D.voice ? "开" : "关") +
      " · AI 对话 " +
      (D.chat ? "开" : "关") +
      "。总开关影响全部受管设备，开启时插件会读取小爱对话。</small>" +
      btn(
        "switch",
        D.listen ? "关闭全部监听与口令" : "开启全部监听与口令",
        "wide",
      ) +
      "</details>",
  );
  $("#vmode").onchange = (ev) =>
    ($("#vhelp").textContent = modeHelp[ev.target.value]);
}
async function voiceAction(k) {
  if (k === "voice") return voicePanel();
  if (k === "savepolicy") {
    const policy = {
      mode: $("#vmode").value,
      triggers: D.policies[T.device_id].triggers,
      fuzzy: $("#vfuzzy").checked,
      record: $("#vrecord").checked,
    };
    await family("save", { policy });
    await init();
    toast("已保存语音设置");
    return;
  }
  if (k === "switch" && confirm("确认修改全部受管音箱的语音开关？")) {
    await api("voice", { on: !D.listen });
    return init();
  }
  if (k === "endsession") {
    await family("exit");
    return voicePanel();
  }
  if (k === "diagnose" || k === "clearlog") {
    const r = await family(k === "clearlog" ? "clear" : "read");
    return pop(
      "分流记录",
      "<small>" +
        e(T.name) +
        " · " +
        (r.policy.record ? "最近 24 条" : "未开启临时记录") +
        "</small>" +
        r.history
          .map(
            (x) =>
              '<div class="panelnote"><small>' +
              new Date(x.time).toLocaleTimeString() +
              " · " +
              e(routes[x.route]) +
              "</small><b>" +
              e(x.text) +
              "</b><small>" +
              e(x.reason) +
              " · " +
              e(x.result) +
              "</small></div>",
          )
          .join("") +
        (r.history.length ? btn("clearlog", "清空分流记录") : "暂无记录") +
        btn("voice", "返回语音助手"),
    );
  }
  if (k === "preview")
    return pop(
      "静默模拟",
      "<small>" +
        e(T?.name) +
        " · " +
        e(voiceState()) +
        '。按已保存策略推演，不调用模型、不执行动作或播报。</small><input id="say" maxlength="300" placeholder="例如，打开客厅灯"><div class="choices">' +
        [
          "打开客厅灯",
          "今天天气怎么样",
          "下一集",
          (D.prefs.roles.find((r) => r.on)?.name || "小智") +
            "，为什么天是蓝的",
          ...(D.commands[0]?.keywords?.slice(0, 1) || []),
        ]
          .map((t) => btn("example", e(t), "quiet"))
          .join("") +
        "</div>" +
        btn("match", "查看处理方式", "primary") +
        '<div id="result" aria-live="polite"></div>' +
        btn("voice", "返回语音助手"),
    );
  if (k === "match") {
    const text = $("#say").value.trim();
    if (!text) throw Error("请先输入一句话");
    const r = await family("simulate", { text });
    $("#result").innerHTML =
      '<div class="panelnote"><b>' +
      e(routes[r.route]) +
      "</b><p>" +
      e(r.reason) +
      "</p><small>" +
      e(r.steps.map((x) => steps[x] || x).join(" → ")) +
      "</small><small>" +
      (r.playing
        ? "家庭内容正在播放"
        : r.paused
          ? "家庭内容已暂停"
          : "无活动家庭播放") +
      (r.session ? " · 聊天窗口内" : "") +
      (!D.listen ? " · 实际监听已关闭" : "") +
      "</small></div>";
  }
}

const heart = (glyphPath) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="' +
  (glyphPath ? "currentColor" : "none") +
  '"><path d="M12 21 3.6 12.5C-2 6 6 0 12 6c6-6 14 0 8.4 6.5Z"/></svg>';
const queueIcon = () => glyph("M3 5h18M3 11h18M3 17h10m4-2 4 3-4 3Z");
const pins = () => JSON.parse(localStorage.homePins || "[]");
let favorites = new Set(),
  orderBy = "new",
  listening = {};
const favoriteButton = (id) =>
  btn(
    "heart:" + id,
    heart(favorites.has(id)),
    "heart" + (favorites.has(id) ? " loved" : ""),
    favorites.has(id) ? "取消收藏" : "收藏",
  );
function home() {
  view.innerHTML =
    '<div class="columns"><div><div class="hero" id="player"></div><div class="launch">' +
    [
      ["facet:fav", heart(true), "我的收藏"],
      ["facet:recent", glyph("M12 3a9 9 0 1 0 .01 0M12 7v5l4 2"), "最近播放"],
      ["hub", queueIcon(), "我的歌单"],
      ["tab2", ic(2), "AI 伙伴"],
    ]
      .map(([a, icon, t]) => btn(a, icon + t))
      .join("") +
    '</div></div><div id="listen"></div></div>';
  const version = rev;
  const paint = () => {
    if (version !== rev || !$("#listen")) return;
    const pinned = pins(),
      score = (l) => listening.scores?.[l.id] || 0;
    const lists = personal()
      .sort(
        (a, b) =>
          Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)) ||
          score(b) - score(a),
      )
      .slice(0, Math.max(4, pinned.length));
    $("#listen").innerHTML =
      '<div class="bar"><h2>常听歌单</h2>' +
      btn("hub", "全部 ›", "quiet") +
      "</div>" +
      (lists.length
        ? '<div class="featured">' +
          lists
            .map(
              (l, i) =>
                '<div class="mix shade' +
                (i % 4) +
                '">' +
                btn(
                  "list:" + l.id,
                  "<strong>" +
                    e(l.name) +
                    "</strong><small>" +
                    (pinned.includes(l.id) ? "已置顶 · " : "") +
                    Number(l.song_count || 0) +
                    " 首</small>",
                ) +
                (l.song_count
                  ? btn("quickList:" + l.id, ic(4), "round", "播放歌单")
                  : "") +
                "</div>",
            )
            .join("") +
          "</div>"
        : btn("hub", "去整理歌单 ›")) +
      '<div class="bar"><h2>最近播放</h2>' +
      btn("facet:recent", "全部 ›", "quiet") +
      '</div><div class="card">' +
      (listening.recent?.length
        ? listening.recent
            .map((x) =>
              btn(
                "recentPlay:" + x.id,
                "<div>" + e(x.title) + "</div>" + ic(4),
                "row",
              ),
            )
            .join("")
        : "<small>听过的音频会出现在这里</small>") +
      "</div>";
  };
  paint();
  api("listening")
    .then((x) => {
      if (version === rev) {
        listening = x;
        paint();
      }
    })
    .catch(fail);
  api("members", { id: 1 })
    .then((x) => {
      if (version === rev) {
        favorites = new Set(x.ids);
        if ($("#player .heart"))
          $("#player .heart").outerHTML = favoriteButton(P.current_song.id);
      }
    })
    .catch(fail);
}
function mini() {
  const song = P.current_song;
  $(".mini")?.remove();
  if (!page || !song || P.state === "stopped") return;
  nav.insertAdjacentHTML(
    "beforeend",
    '<div class="mini">' +
      btn("tab0", e(song.title || "小米音箱")) +
      btn(
        P.native ? (P.is_playing ? "pauseNative" : "resumeNative") : "toggle",
        ic(P.is_playing ? 5 : 4),
        "",
        P.is_playing ? "暂停" : "继续",
      ) +
      (P.native ? "" : btn("nowQueue", queueIcon(), "", "播放队列")) +
      btn("halt", ic(9), "", "停止播放") +
      "</div>",
  );
}
const duration = (n) =>
  Math.floor((n || 0) / 60) +
  ":" +
  String(Math.floor((n || 0) % 60)).padStart(2, "0");
function volumeSlider() {
  return (
    '<div class="level">' +
    ic(8) +
    '<input aria-label="音箱音量" type="range" min="0" max="100" value="' +
    Number(P.volume ?? 0) +
    '"><output>' +
    e(P.volume ?? "—") +
    "%</output></div>"
  );
}
function volumePanel() {
  sheet(
    "音箱音量",
    volumeSlider() +
      '<div class="presets">' +
      [10, 20, 30, 50].map((n) => tap(String(n), n + "%")).join("") +
      "</div>",
    async (action) => {
      await setLevel(Number(action), $("#tray .level"));
    },
  );
}
async function setLevel(value, el) {
  if (!T || !el || el.dataset.busy) return;
  const target = T;
  el.dataset.busy = "true";
  const slider = el.querySelector("input"),
    out = el.querySelector("output");
  slider.disabled = true;
  try {
    await api("control", {
      target,
      action: "mina/volume",
      params: { volume: value },
    });
    if (T === target) {
      P.volume = value;
      slider.value = value;
      out.textContent = value + "%";
    }
    setTimeout(refresh, 900);
  } catch (x) {
    slider.value = P.volume ?? 0;
    out.textContent = (P.volume ?? "—") + "%";
    if (tray.open) $("#sheetError").textContent = x.message;
    else fail(x);
  } finally {
    slider.disabled = false;
    delete el.dataset.busy;
  }
}
const artwork = (song) =>
  song?.id ? "api/art?song=1&id=" + Number(song.id) : "land.svg";
function transport() {
  const playing = P.is_playing;
  return btn(
    P.native ? (playing ? "pauseNative" : "resumeNative") : "toggle",
    ic(playing ? 5 : 4),
    "play",
    playing ? "暂停" : "继续",
  );
}
function showDetails() {
  if (!P.current_song) return;
  pop(
    "播放详情",
    '<section id="fullPlayer"><div id="record"></div>' +
      volumeSlider() +
      '<div id="upNext"></div></section>',
  );
  renderDetails();
}
function renderDetails() {
  const area = $("#modal[open] #fullPlayer");
  if (!area) return;
  const song = P.current_song;
  if (!song) return close();
  const key = JSON.stringify([
    T?.device_id,
    !!P.native,
    song.id,
    song.title,
    song.artist,
  ]);
  const changed = area.dataset.song !== key;
  const rec = $("#record");
  if (changed) {
    area.dataset.song = key;
    rec.innerHTML =
      '<img alt="" src="' +
      artwork(song) +
      '"><h2>' +
      e(song.title) +
      "</h2><small>" +
      e(
        [song.artist, song.album, song.format, T?.name]
          .filter(Boolean)
          .join(" · "),
      ) +
      '</small><div class="elapsed"></div><div class="deck"></div>';
    const queue = $("#upNext");
    queue.innerHTML = P.native ? "" : "读取播放队列…";
    if (!P.native)
      family("nowQueue")
        .then((data) => {
          if (area.dataset.song !== key) return;
          queue.innerHTML =
            "<h3>播放队列</h3>" +
            (data.songs?.length
              ? data.songs
                  .map(
                    (x, i) =>
                      '<div class="row ' +
                      (i === data.index ? "currentSong" : "") +
                      '">' +
                      (i === data.index ? ic(4) : i + 1) +
                      "<div>" +
                      e(x.title) +
                      "</div></div>",
                  )
                  .join("")
              : "当前没有本地队列");
        })
        .catch(() => {
          if (area.dataset.song === key) queue.textContent = "暂时无法读取队列";
        });
  }
  rec.querySelector(".elapsed").textContent =
    duration(P.position) + " / " + duration(P.duration);
  rec.querySelector(".deck").innerHTML =
    (P.native ? "" : btn("previous", ic(6), "", "上一首")) +
    transport() +
    (P.native ? "" : btn("next", ic(7), "", "下一首")) +
    btn("halt", ic(9), "", "停止播放");
  const level = area.querySelector(".level");
  if (
    !level.dataset.busy &&
    P.volume != null &&
    !level.matches(":focus-within")
  ) {
    level.querySelector("input").value = P.volume;
    level.querySelector("output").textContent = P.volume + "%";
  }
}
function player() {
  const box = $("#player");
  if (!box) return;
  renderDetails();
  const song = P.current_song;
  const volume = btn("volume", ic(8), "", "调节音量");
  const stop = btn("halt", ic(9), "", "停止播放");
  if (!song) {
    box.innerHTML =
      '<div class="idle"><small>' +
      (!T
        ? "暂无受管音箱"
        : P.unconfirmed
          ? "音箱状态暂未确认"
          : "当前没有播放") +
      "</small><h2>今天想听点什么？</h2>" +
      btn("tab1", ic(4) + "去选歌", "play") +
      "</div>" +
      (T
        ? '<div class="playerExtras">' +
          sleepButton() +
          volume +
          (P.unconfirmed ? stop : "") +
          "</div>"
        : "");
    return;
  }
  const label = P.unconfirmed
    ? "音箱状态暂未确认"
    : !P.is_playing
      ? "已暂停"
      : P.native
        ? "小米音箱播放中"
        : "正在播放";
  const info =
    '<img class="cover" src="' +
    artwork(song) +
    '" alt=""><small>' +
    label +
    "</small><strong>" +
    e(song.title || "音箱正在播放") +
    "</strong><small>" +
    e(song.artist || T?.name) +
    "</small>";
  box.innerHTML =
    btn("details", info, "songInfo", "查看播放详情") +
    '<div class="bar progress"><small>' +
    duration(P.position) +
    "</small>" +
    (P.native || !P.duration
      ? '<progress value="' +
        Number(P.position || 0) +
        '" max="' +
        Number(P.duration || 1) +
        '"></progress>'
      : '<input aria-label="进度" type="range" id="seek" max="' +
        Math.floor(P.duration) +
        '" value="' +
        Math.floor(P.position || 0) +
        '">') +
    "<small>" +
    duration(P.duration) +
    "</small></div>" +
    '<div class="bar controls">' +
    (P.native
      ? transport()
      : modeButton() +
        btn("previous", ic(6), "", "上一首") +
        transport() +
        btn("next", ic(7), "", "下一首") +
        btn("nowQueue", queueIcon(), "", "播放队列")) +
    "</div>" +
    '<div class="playerExtras">' +
    (!P.native && song.id ? favoriteButton(song.id) : "") +
    sleepButton() +
    volume +
    stop +
    "</div>";
}
async function refresh() {
  if (!T) {
    player();
    return;
  }
  if (loading || document.hidden) return;
  const target = T;
  loading = true;
  try {
    let r = await api("status", { target });
    if (T === target) {
      P = r.player || {};
      timer = r.timer || {};
      if (page) return mini();
      if (
        !$("#player :active, #fullPlayer :active") &&
        !["vol", "seek", "mode"].includes(document.activeElement?.id)
      )
        player();
    }
  } catch (x) {
    if ($("#player"))
      $("#player").innerHTML =
        "状态读取失败 " +
        btn("refresh", "重试") +
        btn("halt", ic(9), "", "停止播放");
  } finally {
    loading = false;
  }
}
setInterval(refresh, 5500);
async function control(action, params = {}) {
  if (!T) throw Error("请先选择音箱");
  await api("control", {
    target: T,
    action: action.includes("/") ? action : "player/" + action,
    params,
  });
  if (!$("#modal[open] #fullPlayer")) close();
  toast("已发送到 " + T.name);
  document.activeElement?.blur();
  setTimeout(refresh, 700);
}
const selected = () => D.lists.find((l) => l.id == playlist);
const albums = () =>
  D.lists.filter((l) => !l.is_virtual && l.type === "normal");
const personal = () =>
  albums().filter((l) => l.id > 2 && l.id < 9007199254740991);
let hub = true,
  batchPool = [];
async function library(v) {
  const section =
    hub || playlist > 2 ? "lists" : facet === "tags" ? "tags" : "all";
  const allView = !hub && !facet && !playlist;
  view.innerHTML =
    '<div class="libraryTop"><div class="sections">' +
    [
      ["all", "facet:", "全部音频"],
      ["lists", "hub", "歌单"],
      ["tags", "facet:tags", "标签"],
    ]
      .map(([key, a, t]) => btn(a, t, section === key ? "chosen" : ""))
      .join("") +
    "</div>" +
    (!hub
      ? btn(
          "findTracks",
          glyph("M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6"),
          "findIcon",
          "搜索音频",
        )
      : "") +
    (allView
      ? btn("upload", ic(11), "primary", "上传音频")
      : facet === "tags" && !hub
        ? btn("newtag", "＋", "round", "新建标签")
        : "") +
    '</div><div id="libMain" class="shelf"></div>';
  if (hub) {
    $("#libMain").innerHTML = collectionSection(personal());
    return;
  }
  $("#libMain").innerHTML =
    (playlist || facet === "recent"
      ? '<div class="bar">' +
        btn(playlist > 2 ? "hub" : "tab0", "‹ 返回", "quiet") +
        '<h2 class="listname">' +
        e(playlist === 1 ? "我的收藏" : selected()?.name || "最近播放") +
        "</h2></div>"
      : "") +
    '<div id="groups"></div><div id="findBar" ' +
    (keyword ? "" : "hidden") +
    '><input id="search" type="search" enterkeyhint="search" placeholder="名称、别名、作者、标签" value="' +
    e(keyword) +
    '">' +
    btn("search", "搜索") +
    btn("clear", "取消", "quiet") +
    '</div><div id="tracks" class="card">正在读取…</div>';
  $("#search").onkeydown = (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) act("search").catch(fail);
    if (ev.key === "Escape") act("clear").catch(fail);
  };
  const all = await api("catalog");
  const fav = await api("members", { id: 1 });
  if (v !== rev) return;
  favorites = new Set(fav.ids);
  let items = all;
  if (playlist) {
    const result = await api("members", { id: playlist });
    const byId = new Map(all.map((x) => [x.id, x]));
    items = (result.ids || []).map((id) => byId.get(id)).filter(Boolean);
  } else if (facet === "recent") {
    const ids = await api("recent");
    items = ids.map((id) => all.find((x) => x.id === id)).filter(Boolean);
  }
  if (v !== rev || !$("#tracks")) return;
  if (["artist", "album", "tags"].includes(facet)) {
    const groups = new Map();
    for (const song of all) {
      const keys = splitWords(song[facet] || "");
      for (const name of keys.length ? keys : ["未分类"]) {
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(song);
      }
    }
    if (facet === "tags")
      for (const name of D.tagNames || [])
        if (!groups.has(name)) groups.set(name, []);
    groupValues = [...groups.keys()];
    if (!groups.has(filterValue)) filterValue = "";
    libTags = groupValues
      .filter((name) => name !== "未分类")
      .map((name) => ({ name, count: groups.get(name).length }));
    const chips = ["", ...groupValues]
      .map((name, i) =>
        btn(
          "filter:" + i,
          "<span>" +
            e(name || "全部") +
            "</span>" +
            " <small>" +
            (name ? groups.get(name).length : all.length) +
            "</small>",
          name === filterValue ? "primary" : "",
        ),
      )
      .join("");
    $("#groups").innerHTML =
      '<div class="tagStrip"><div class="filters">' +
      chips +
      "</div>" +
      btn("expandTags", glyph("M5 9l7 7 7-7"), "quiet", "全部标签与管理") +
      "</div>";
    const rail = $("#groups .filters"),
      active = rail.querySelector(".primary");
    if (active.offsetLeft + active.offsetWidth > rail.clientWidth)
      rail.scrollLeft =
        active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
    if (filterValue) items = groups.get(filterValue);
  }
  if (keyword)
    items = items.filter((x) =>
      [x.title, x.album, x.artist, x.tags, x.aliases]
        .join(" ")
        .toLowerCase()
        .includes(keyword.toLowerCase()),
    );
  if (allView && orderBy === "name")
    items.sort((a, b) => a.title.localeCompare(b.title, "zh-CN"));
  if (allView && orderBy === "plays") {
    const data = await api("listening");
    if (v !== rev) return;
    items.sort((a, b) => (data.counts[b.id] || 0) - (data.counts[a.id] || 0));
  }
  const r = { total: items.total ?? items.length };
  batchPool = items;
  if (offset >= items.length) offset = 0;
  tracks = items.slice(offset, offset + 50);
  $("#tracks").innerHTML =
    '<div class="bar queueBar">' +
    (tracks.length
      ? btn(
          "playAll",
          ic(4) + "播放全部 <small>" + items.length + "</small>",
          "queuePlay",
        )
      : "<b>暂无音频</b>") +
    (allView ? btn("sortSongs", "排序", "quiet") : "") +
    (playlist > 2 ? btn("album", "管理", "quiet") : "") +
    (tracks.length ? btn("batch", "多选", "quiet") : "") +
    "</div>" +
    (playlist && !keyword && tracks.length
      ? btn("resume", "从上次位置继续 ›", "quiet resumeLine")
      : "") +
    tracks
      .map(
        (s, i) =>
          '<div class="row">' +
          btn(
            "play:" + i,
            "<strong>" +
              e(s.title) +
              "</strong><small>" +
              e(s.tags || s.artist || s.album || s.format) +
              " · " +
              duration(s.duration) +
              "</small>",
            "trackTitle",
          ) +
          (playlist > 2
            ? btn("unlist:" + i, "移出", "unlink")
            : favoriteButton(s.id)) +
          btn("collect:" + i, "＋", "addSong", "加入歌单或标签") +
          btn("more:" + i, "•••", "quiet moreSong", "更多") +
          "</div>",
      )
      .join("") +
    (!tracks.length
      ? '<div class="stack"><b>' +
        (keyword
          ? "没有找到匹配内容"
          : playlist
            ? "歌单里还没有音频"
            : filterValue
              ? "这个标签下还没有音频"
              : "从第一份音频开始") +
        "</b>" +
        btn(
          keyword ? "clear" : "list:0",
          keyword ? "清空搜索" : playlist ? "去全部音频添加" : "去全部音频添加",
        ) +
        "</div>"
      : "") +
    '<div class="bar">' +
    (offset ? btn("back", "上一页") : "") +
    "<small>共 " +
    e(r.total ?? tracks.length) +
    " 首</small>" +
    (offset + tracks.length < r.total ? btn("forward", "下一页") : "") +
    "</div>";
}
async function show(p) {
  if (page !== p) window.scrollTo(0, 0);
  page = p;
  document.body.classList.toggle(
    "libraryOnly",
    p === 1 && D.devices.length === 1,
  );
  const v = ++rev;
  close();
  nav.innerHTML = [0, 1, 3]
    .map((i) =>
      btn(
        "tab" + i,
        ic(i) + names[i],
        p === i || (p === 2 && i === 3) ? "active" : "",
      ),
    )
    .join("");
  mini();
  if (p === 0) {
    home();
    player();
    await refresh();
  }
  if (p === 1) await library(v);
  if (p === 2) ai();
  if (p === 3) settings();
}
function reply() {
  if ($("#reply"))
    $("#reply").innerHTML = lastChat
      ? '<div class="bubble">' +
        e(lastChat) +
        "</div>" +
        '<div class="choices">' +
        btn("speak", "在音箱播报") +
        btn("saveanswer", "保存文字") +
        "</div>"
      : "";
}
function settings() {
  view.innerHTML =
    '<h1>家庭管理</h1><div class="card">' +
    row("setup", "初次设置", "选择音箱、同步家庭模式") +
    row("devices", "音箱设备", e(T?.name || "未选择")) +
    row(
      "publishing",
      "家庭模式",
      D.syncWarning ||
        (D.publishing
          ? "已启用 · 同步配置或恢复原版指令"
          : "未启用 · 使用插件原有语音指令"),
    ) +
    row("voice", "语音助手", voiceState()) +
    row("tab2", "AI 伙伴与唤醒词", e(activeNames())) +
    row("commands", "自定义口令", D.commands.length + " 条规则") +
    row("schedule", "定时任务", "查看计划与开关") +
    '</div><h2>家庭与使用</h2><div class="card">' +
    row("stats", "使用分析", "收听趋势、未命中点播与 Token 用量") +
    row("history", "对话历史", "搜索 AI 问答 · 查看使用分析") +
    row("profile", "孩子档案", "昵称、年龄和兴趣 · 选填") +
    row("budget", "AI 预算与用量", budgetText()) +
    '</div><h2>存储与账号</h2><div class="card">' +
    "<small>磁盘剩余 " +
    e(D.free) +
    " GB</small>" +
    row("reload", "刷新数据") +
    row("logout", "退出登录", "Songloft") +
    "</div>";
}
function actions(c) {
  return c.actions
    .map(
      (v) =>
        (({
          play_playlist: "播放歌单",
          play_song: "播放音乐",
          play_artist: "播放歌手",
          set_volume: "音量",
          sleep_timer: "停止定时",
          next: "下一首",
          previous: "上一首",
          resume: "继续",
          stop: "停止",
        })[v.type] || v.type) +
        " " +
        (v.value ?? ""),
    )
    .join(" → ");
}
function fail(x) {
  toast(x.message || "操作失败");
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function upload() {
  if (activeUpload) return;
  const files = [...$("#files").files],
    folder = "音频";
  if (!files.length || !folder) throw Error("请先选择文件");
  const progress = $("#progress");
  delete progress.dataset.single;
  activeUpload = true;
  let done = 0,
    errors = [];
  try {
    for (const file of files) {
      try {
        const hash = await crypto.subtle.digest(
          "SHA-256",
          await new Blob([
            folder,
            file.name,
            String(file.size),
            String(file.lastModified),
            file.slice(0, 65536),
          ]).arrayBuffer(),
        );
        const key = [...new Uint8Array(hash)]
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("");
        const path =
          "upload?" +
          new URLSearchParams({
            key,
            folder,
            name: file.name,
            size: file.size,
          });
        let { offset } = await api(path + "&probe=1");
        while (offset < file.size) {
          progress.textContent =
            file.name + " · " + Math.round((offset / file.size) * 100) + "%";
          const r = await api(
            path + "&offset=" + offset,
            {},
            file.slice(offset, offset + 2097152),
          );
          offset = r.offset;
        }
        if (!file.size) throw Error("空文件");
        if (files.length === 1) progress.dataset.single = key;
        done++;
      } catch (x) {
        errors.push(file.name + " " + x.message);
      }
    }
    progress.textContent = "已上传 " + done + " 个。" + errors.join("；");
    if (done && progress.isConnected) await jobs();
  } finally {
    activeUpload = false;
  }
}
async function scan(folder) {
  await api("scan", { folder });
  for (let n = 0; n < 45; n++) {
    await wait(1000);
    const s = await api("scanning");
    if (s.status === "completed") {
      const msg =
        "入库 " +
        s.imported_files +
        "，跳过 " +
        s.skipped_files +
        "，失败 " +
        s.failed_files;
      toast(msg);
      return msg;
    }
    if (s.status === "failed") throw Error(s.error || "扫描失败");
  }
  return "扫描仍在进行，可稍后刷新";
}
let curr;
async function act(a) {
  const [k, j] = a.split(":"),
    i = Number(j);
  if (k === "setup") return setup();
  if (k === "checkSpeaker") return init(true);
  if (k === "pickSpeaker") {
    T = D.devices[i];
    device.value = localStorage.device = T.device_id;
    P = {};
    timer = {};
    return setup(2);
  }
  if (k === "syncSetup") {
    const listen = $("#listenSetup")?.checked;
    await api("publish", {enabled:true});
    if (listen) {
      await api("voice", {on:true});
      D.listen = D.voice = true;
    }
    D.publishing = true;
    return setup(3);
  }
  if (k === "later" || k === "finish") {
    localStorage.homeIntroduced = "1";
    page = k === "finish" ? i : 0;
    return init();
  }
  if ((k==="ask"||k==="match") && D.publishing===false) {
    return toast("请先到设置 → 家庭模式，启用并同步");
  }
  if (k === "publishing") {
    return pop(
      "家庭模式",
      "<p>启用后，所有受管音箱共用家庭曲库。插件会保存角色提示词、家庭偏好、预算和曲目索引，关闭 Home 后仍可点播。</p><small>音频文件留在 Songloft。关闭家庭模式会移除插件中的家庭配置，恢复原版指令，Home 内的资料不会删除。</small>" +
        btn(
          "setPublishing:1",
          D.publishing ? "重新同步" : "启用并同步",
          "primary",
        ) +
        (D.publishing ? btn("setPublishing:0", "关闭家庭模式", "danger") : ""),
    );
  }
  if (k === "setPublishing") {
    await api("publish", { enabled: i === 1 });
    await init();
    if (!D.syncWarning) toast(i ? "家庭配置已同步" : "已恢复原版指令");
    return;
  }
  if (k === "findTracks") {
    if (!$("#findBar").hidden) return act("clear");
    $("#findBar").hidden = false;
    $("#search").focus();
    return;
  }
  if (k === "expandTags") {
    const rail = $("#groups .filters");
    sheet(
      "全部标签",
      '<div class="filters tagPicker">' +
        [...rail.children]
          .map((el) => tap(el.dataset.a, el.innerHTML, el.className))
          .join("") +
        "</div>" +
        tap("manageTags", "管理标签", "wide"),
      async (action) => {
        tray.close();
        await act(action);
      },
    );
    return;
  }
  if (k === "details") return showDetails();
  if (k === "volume") return volumePanel();
  if (k === "close") return close();
  if (extraActions[k]) return extraActions[k](i, j);
  if (k === "newtask")
    return pop(
      "新建定时任务",
      "<small>目标 · " +
        e(T?.name) +
        '，按服务器北京时间执行。保存后手动启用。</small><input id="taskname" placeholder="任务名称"><label>执行时间<input type="time" id="when" value="20:30"></label><div class="choices">' +
        [1, 2, 3, 4, 5, 6, 0]
          .map(
            (x) =>
              '<label><input type="checkbox" class="weekday" value="' +
              x +
              '" checked>周' +
              "日一二三四五六"[x] +
              "</label>",
          )
          .join("") +
        '</div><label>动作<select id="tasklist">' +
        options([
          [0, "停止播放"],
          ...albums().map((l) => [l.id, "播放 " + l.name]),
        ]) +
        '</select></label><label>播放音量<input id="taskvolume" type="number" value="20" min="0" max="100"></label><label>播放几分钟后停止（选填）<input id="taskduration" type="number" min="1" max="999"></label>' +
        btn("savetask", "保存为暂停状态", "primary"),
    );
  if (k === "savetask") {
    await api("newtask", {
      target: T,
      id: +$("#tasklist").value,
      name: $("#taskname").value.trim(),
      time: $("#when").value,
      days: [...document.querySelectorAll(".weekday:checked")].map(
        (x) => +x.value,
      ),
      volume: +$("#taskvolume").value,
      duration: +$("#taskduration").value,
    });
    return act("schedule");
  }
  if (k === "task") {
    const t = window.tasks[i];
    return pop(
      e(t.name),
      "<small>" +
        e(t.schedule.time) +
        " · " +
        e(
          t.schedule.weekdays
            ?.map((x) => "周" + "日一二三四五六"[x])
            .join(" ") || t.schedule.type,
        ) +
        "</small>" +
        btn("flip:" + i, t.enabled ? "暂停任务" : "启用任务") +
        btn("deletetask:" + i, "删除任务"),
    );
  }
  if (k === "deletetask" && confirm("删除此任务？")) {
    await api("deletetask", { task: window.tasks[i].id });
    return act("schedule");
  }
  if (k === "master" && confirm("将影响全部定时计划，确认切换？")) {
    await api("master", { on: !!i });
    return act("schedule");
  }
  if (k === "rule") return ruleEditor(i);
  if (k === "reword" || k === "deletecmd") {
    const commands = structuredClone(D.commands);
    if (k === "deletecmd") {
      if (!confirm("确认删除这条口令？")) return;
      commands.splice(i, 1);
    } else if (i >= 0)
      commands[i].keywords = $("#words")
        .value.split(/[、，,]/)
        .map((w) => w.trim())
        .filter(Boolean);
    if (k === "reword") {
      const keywords = splitWords($("#words").value);
      if (
        !keywords.length ||
        commands.some(
          (x, n) => n !== i && x.keywords.some((w) => keywords.includes(w)),
        )
      )
        throw Error("口令为空或重复");
      const actions = readActions();
      commands[i < 0 ? commands.length : i] = {
        type: "custom",
        enabled: commands[i]?.enabled ?? true,
        keywords,
        actions,
      };
    }
    await api("commands", { commands, before: D.commands });
    await init();
    return act("commands");
  }
  if (
    [
      "voice",
      "switch",
      "preview",
      "match",
      "savepolicy",
      "diagnose",
      "clearlog",
      "endsession",
    ].includes(k)
  )
    return voiceAction(k);
  if (k === "album")
    return pop(
      e(selected().name),
      btn(
        "pin:" + playlist,
        pins().includes(playlist) ? "取消首页置顶" : "置顶到首页",
      ) +
        btn("bind", "关联语音口令", "primary") +
        btn("sort:number_prefix", "按标题中的集数排序") +
        btn("sort:name_asc", "按名称排序") +
        '<label>歌单封面 · PNG 或 JPG，最大 4 MB<input type="file" id="image" accept="image/jpeg,image/png"></label>' +
        btn("cover", "上传封面") +
        btn("oneList:" + playlist, "重命名或删除歌单", "danger"),
    );
  if (k === "sort" && confirm("将永久修改歌单内的顺序，确定吗？")) {
    await api("sort", { id: playlist, how: j });
    return init();
  }
  if (k === "cover") {
    let f = $("#image").files[0];
    if (!f || f.size > 4194304) throw Error("请选择不超过 4 MB 的图片");
    await api("cover?id=" + playlist, {}, f);
    toast("已上传封面");
    return init();
  }
  if (k === "top") {
    await api("move", { id: playlist, song: curr.id });
    return init();
  }
  if (k === "logout") {
    await api("logout");
    return login();
  }
  if (k === "reload") return init();
  if (k.startsWith("tab")) {
    if (k === "tab1") return act("facet:");
    return show(Number(k[3]));
  }
  if (k === "refresh") {
    player();
    return refresh();
  }
  if (k === "list") {
    hub = false;
    facet = "";
    filterValue = "";
    keyword = "";
    playlist = i;
    offset = 0;
    return show(1);
  }
  if (k === "search" || k === "clear") {
    keyword = k === "search" ? $("#search").value.trim() : "";
    offset = 0;
    return show(1);
  }
  if (k === "back" || k === "forward") {
    offset = Math.max(0, offset + (k === "back" ? -50 : 50));
    return show(1);
  }
  if (["toggle", "previous", "next", "stop"].includes(k)) return control(k);
  if (k === "timer") return openTimer();
  if (["min", "songs", "cancel"].includes(k))
    return control(
      "voice-commands/sleep-timer" + (k === "cancel" ? "/cancel" : ""),
      k === "cancel" ? {} : { mode: k === "min" ? "time" : "songs", value: i },
    );
  if (k === "play" || k === "playAll" || k === "resume") {
    if (!T || !batchPool.length) throw Error("请选择音箱和音频");
    if (P.is_playing && !confirm("切换当前音箱播放的内容？")) return;
    const start = k === "play" ? tracks[i] : batchPool[0];
    if (playlist && !keyword) {
      await control("play", {
        playlist_id: playlist,
        ...(k === "resume"
          ? { start_position: "resume" }
          : { song_id: start.id }),
        play_mode: P.play_mode || "order",
      });
    } else {
      await api("queue", {
        target: T,
        ids: batchPool.map((x) => x.id),
        start: start.id,
        label:
          keyword ||
          filterValue ||
          selected()?.name ||
          (facet === "recent" ? "最近播放" : "全部音频"),
        mode: P.play_mode || "order",
      });
    }
    await show(0);
    setTimeout(refresh, 1200);
    return;
  }
  if (k === "more") return trackEditor(tracks[i].id, false);
  if (k === "create") return newCollection("list");
  if (k === "upload") {
    pop(
      "上传音频或视频",
      '<input type="file" id="files" accept="audio/*,video/*,.flac,.m4a,.mp3,.wav,.ogg,.opus,.ape,.m4b,.mkv,.webm" multiple><small>可多选。视频自动提取第一条音轨，不保留画面。上传时保持页面打开，中断后重选原文件续传。单个文件入库后自动打开编辑页，批量上传无需逐首确认。</small><div id="progress" role="status"></div>' +
        btn("start", "开始上传", "primary") +
        '<div id="jobs"></div>' +
        btn("tab1", "查看内容库") +
        btn("scan", "重新扫描音频"),
    );
    return jobs();
  }
  if (k === "start") return upload();
  if (k === "scan") return scan("音频");
  if (k === "devices")
    return pop(
      "受管音箱",
      D.devices
        .map((d, n) =>
          row(
            "target:" + n,
            e(d.name),
            d.device_id === T?.device_id ? "当前播放目标" : "选择",
          ),
        )
        .join("") || "请在家庭音箱插件中绑定设备",
    );
  if (k === "target") {
    device.value = D.devices[i].device_id;
    device.onchange();
    return;
  }
  if (k === "commands")
    return pop(
      "自定义口令",
      D.commands
        .map((c, n) =>
          row(
            "rule:" + n,
            e(c.keywords.join("、")),
            e(actions(c)),
            c.enabled ? "已开启" : "已停用",
          ),
        )
        .join("") +
        btn("rule:-1", "＋ 新增规则", "primary") +
        btn("preview", "静默预览口令") +
        btn("tab1", "浏览内容库"),
    );
  if (k === "enable") {
    let commands = structuredClone(D.commands);
    commands[i].enabled = !commands[i].enabled;
    await api("commands", { before: D.commands, commands });
    return init();
  }
  if (k === "bind")
    return pop(
      "关联语音口令",
      "<label>说出以下内容，将播放「" +
        e(selected().name) +
        '」<input id="alias" value="播放' +
        e(selected().name) +
        '"></label><small>多个说法用逗号分开。保存不会试播。</small><label>开始时音量（选填）<input id="preset" type="number" min="0" max="100"></label><label>几分钟后停止（选填）<input id="minutes" type="number" min="1" max="999"></label>' +
        btn("savebind", "保存", "primary"),
    );
  if (k === "savebind") {
    let keywords = $("#alias")
      .value.split(/[，,、]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      !keywords.length ||
      D.commands.some((c) => c.keywords.some((w) => keywords.includes(w)))
    )
      throw Error("口令为空或与现有口令重复");
    await api("commands", {
      before: D.commands,
      commands: [
        ...D.commands,
        {
          type: "custom",
          keywords,
          enabled: true,
          actions: [
            ...($("#preset").value
              ? [{ type: "set_volume", value: $("#preset").value }]
              : []),
            { type: "play_playlist", value: selected().name },
            ...($("#minutes").value
              ? [{ type: "sleep_timer", value: $("#minutes").value + "分钟" }]
              : []),
          ],
        },
      ],
    });
    toast("已关联歌单");
    return init();
  }
  if (k === "schedule") {
    const s = await api("schedules");
    window.tasks = s.tasks || [];
    return pop(
      "定时任务",
      "<small>任务总开关 · " +
        (s.enabled ? "已开启" : "已关闭") +
        "</small>" +
        (window.tasks
          .map((t, n) =>
            row(
              "task:" + n,
              e(t.name),
              e(t.schedule?.time || ""),
              t.enabled ? "已启用" : "已暂停",
            ),
          )
          .join("") || "暂无定时任务") +
        btn("newtask", "添加计划", "primary") +
        btn(
          "master:" + (s.enabled ? 0 : 1),
          s.enabled ? "关闭任务总开关" : "开启任务总开关",
        ),
    );
  }
  if (k === "flip") {
    const t = window.tasks[i];
    if (confirm("切换这条任务的启用状态？")) {
      await api("schedule", { id: t.id, enabled: !t.enabled });
      return act("schedule");
    }
  }
  if (k === "saveanswer") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lastChat], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "家庭故事-" + Date.now() + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return;
  }
  if (
    k === "speak" &&
    confirm(
      "将在 " + T.name + " 出声，最多朗读前 200 字，可能中断播放，继续吗？",
    )
  )
    return control("mina/tts", { text: lastChat.slice(0, 200) });
  if (k === "ask") {
    chatText = $("#question").value.trim();
    if (!chatText) throw Error("请输入问题");
    $("#question").value = chatText;
    lastChat = "";
    $("#reply").textContent = "正在查询…";
    const r = await api("ask", {
      target: T,
      role: $("#role").value,
      text: chatText,
    });
    if (r.answer) {
      lastChat = r.answer;
      return reply();
    }
    for (let n = 0; n < 38; n++) {
      await wait(1200);
      if (page !== 2) return;
      const h = await api("history", { target: T }),
        v = h.history?.find((x) => x.id === r.task_id);
      if (v?.assistant) {
        lastChat = v.assistant;
        reply();
        if (!["generating", "queued"].includes(v.phase)) return;
      }
      if (v?.phase === "failed") {
        $("#reply").textContent = "模型未能回答，请检查插件的 AI 配置";
        return;
      }
    }
    if ($("#reply")) $("#reply").textContent = "暂未收到回答，请稍后再试";
  }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-a]");
  if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.a === "example") {
      $("#say").value = b.textContent;
      await voiceAction("match");
    } else await act(b.dataset.a);
  } catch (x) {
    fail(x);
  } finally {
    b.disabled = false;
  }
});
document.addEventListener("change", (ev) => {
  const { id, value } = ev.target;
  if (["vol", "seek", "mode"].includes(id)) ev.target.blur();
  if (id === "lists") act("list:" + value).catch(fail);
  if (ev.target.matches(".level input"))
    setLevel(+value, ev.target.parentElement);
  if (id === "mode") control("mode", { play_mode: value }).catch(fail);
  if (id === "seek") control("seek", { position: +value }).catch(fail);
});
document.addEventListener("input", (ev) => {
  if (ev.target.matches(".level input"))
    ev.target.nextElementSibling.textContent = ev.target.value + "%";
});
window.addEventListener("DOMContentLoaded", () =>
  init().catch((x) => {
    if (!$("form")) {
      view.innerHTML = btn("reload", "重试连接");
      fail(x);
    }
  }),
);
