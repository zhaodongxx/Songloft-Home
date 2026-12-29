"use strict";
let facet = "",
  filterValue = "",
  range = "7",
  from = "",
  to = "",
  section = "听过什么",
  missWords = [],
  activeRole = "",
  jobsTimer;
const activeNames = () =>
  D.prefs.roles
    .filter((x) => x.on)
    .map((x) => x.name)
    .join("、") || "无启用角色";
const splitWords = (s) => [
  ...new Set(
    s
      .split(/[、，,\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
const checkBox = (id, title, v) =>
  '<label class="linecheck"><input type="checkbox" id="' +
  id +
  '" ' +
  (v ? "checked" : "") +
  ">" +
  title +
  "</label>";
const field = (id, label, v = "", type = "text") =>
  "<label>" +
  label +
  '<input id="' +
  id +
  '" type="' +
  type +
  '" value="' +
  e(v) +
  '" ' +
  (type === "number" ? 'min="0" step="any"' : "") +
  "></label>";
const money = (x) => "¥" + Number(x || 0).toFixed(4);
const budgetText = () =>
  (D.prefs.budget && D.spent >= D.prefs.budget * 0.8
    ? D.spent >= D.prefs.budget
      ? "本月已达预算 · "
      : "已用八成以上 · "
    : "") +
  "本月约 " +
  money(D.spent) +
  (D.prefs.budget ? " / ¥" + D.prefs.budget : " · 未设限");
async function jobs() {
  clearTimeout(jobsTimer);
  const el = $("#jobs");
  if (!el) return;
  const list = await api("jobs");
  if (!el.isConnected || !modal.open) return;
  const progress = $("#progress"),
    single = progress?.dataset.single;
  const job = single && list.find((x) => x.key === single);
  if (job && !job.busy) {
    delete progress.dataset.single;
    if (job.track) return trackEditor(job.track, true);
  }
  el.innerHTML = list
    .slice(0, 20)
    .map(
      (x) =>
        '<div class="row"><div>' +
        e(x.name) +
        "<small>" +
        e(x.status) +
        "</small></div>" +
        (x.track ? btn("editjob:" + x.track, "编辑") : "") +
        "</div>",
    )
    .join("");
  if (list.some((x) => x.busy))
    jobsTimer = setTimeout(() => jobs().catch(fail), 1600);
}
function ai() {
  const roles = D.prefs.roles,
    enabled = roles.filter((x) => x.on);
  const cards = roles.map((r, i) =>
    row(
      "persona:" + i,
      "<strong>" + e(r.name) + "</strong>",
      e(r.desc),
      r.on ? '<span class="on">已开启</span>' : "未启用",
    ),
  );
  view.innerHTML =
    '<div class="bar"><h1>AI 伙伴</h1>' +
    btn("history", "对话历史") +
    "</div>" +
    '<div class="hero"><small>小爱同学，' +
    e(enabled[0]?.name || "请先启用角色") +
    "</small><h2>为什么星星会眨眼？</h2>说出角色名字，三分钟内可以接着问。说“退出对话”结束。</div>" +
    (D.prefs.budget && D.spent >= D.prefs.budget * 0.8
      ? row("budget", budgetText())
      : "") +
    '<div class="card">' +
    cards.filter((_, i) => roles[i].on).join("") +
    row("profile", "孩子档案", "所有角色共享 · 选填") +
    "</div>" +
    (enabled.length
      ? '<div class="card stack"><label>和谁聊聊<select id="role">' +
        options(
          enabled.map((x) => [x.name, x.name]),
          activeRole,
        ) +
        '</select></label><textarea id="question" rows="2" placeholder="写下问题，默认只在手机回答"></textarea>' +
        btn("ask", "发送问题", "primary") +
        '<div id="reply"></div><small>' +
        e(D.model) +
        " · 对话写入插件历史</small></div>"
      : "") +
    '<div class="bar"><h2>更多角色</h2>' +
    btn("persona:-1", "＋ 新建") +
    '</div><div class="card">' +
    cards.filter((_, i) => !roles[i].on).join("") +
    "</div>";
  if ($("#role"))
    $("#role").onchange = (ev) => {
      activeRole = ev.target.value;
      lastChat = "";
      reply();
    };
  reply();
}
async function savePrefs(update) {
  const p = structuredClone(D.prefs);
  update(p);
  D.prefs = await api("prefs", p);
  lastChat = "";
  close();
  await show(page);
  toast("已保存");
}
const commandsMap = {
  play_playlist: "播放歌单",
  play_song: "播放单曲",
  play_artist: "播放作者",
  set_volume: "设置音量",
  sleep_timer: "定时停止",
  next: "下一首",
  previous: "上一首",
  resume: "继续",
  stop: "停止",
  cancel_sleep_timer: "取消定时",
};
function stepCard(x) {
  const list = { ...commandsMap };
  if (!list[x.type]) list[x.type] = x.type;
  return (
    '<div class="step"><div class="bar"><select aria-label="动作">' +
    options(Object.entries(list), x.type) +
    "</select>" +
    btn("delstep", "移除", "quiet") +
    '</div><input aria-label="动作参数" value="' +
    e(x.value) +
    '" list="listnames"><input aria-label="歌手" placeholder="指定歌手（可留空）" value="' +
    e(x.artist) +
    '"></div>'
  );
}
function updateStep(el) {
  const k = el.querySelector("select").value,
    [v, a] = el.querySelectorAll("input");
  a.hidden = k !== "play_song";
  v.hidden = !/^(play_|sleep_timer|set_volume)/.test(k);
  v.placeholder =
    {
      set_volume: "0 到 100",
      sleep_timer: "例如 20分钟",
      play_song: "完整曲名",
      play_artist: "作者名",
    }[k] || "选择或输入歌单名";
  v.setAttribute("list", k === "play_playlist" ? "listnames" : "none");
}
function ruleEditor(i) {
  const c = D.commands[i] || {
    keywords: [],
    actions: [{ type: "play_playlist" }],
  };
  pop(
    i < 0 ? "新增规则" : "编辑规则",
    '<label>说法 · 逗号分隔<textarea rows="4" id="words">' +
      e(c.keywords.join("，")) +
      '</textarea></label><small>按顺序执行，例如先设音量，再播放歌单，最后设置定时。</small><datalist id="listnames">' +
      options(albums().map((x) => [x.name, x.name])) +
      '</datalist><div id="steps">' +
      c.actions.map(stepCard).join("") +
      "</div>" +
      btn("addstep", "＋ 添加动作") +
      btn("reword:" + i, "保存", "primary") +
      (i < 0
        ? ""
        : btn("enable:" + i, c.enabled ? "停用" : "启用") +
          btn("deletecmd:" + i, "删除口令")),
  );
  $("#steps").querySelectorAll(".step").forEach(updateStep);
  $("#steps").onchange = (ev) => {
    if (ev.target.matches("select")) {
      let x = ev.target.parentNode.parentNode;
      x.querySelector("input").value = "";
      updateStep(x);
    }
  };
  $("#steps").onclick = (ev) => {
    if (ev.target.dataset.a === "delstep") ev.target.closest(".step").remove();
  };
}
function readActions() {
  const a = Array.from($("#steps").children, (x) => {
    const type = x.querySelector("select").value,
      [v, w] = x.querySelectorAll("input");
    if (!v.hidden && !v.value.trim()) throw Error("请填写动作参数");
    return {
      type,
      ...(v.hidden ? {} : { value: v.value.trim() }),
      ...(w.hidden || !w.value ? {} : { artist: w.value.trim() }),
    };
  });
  if (!a.length) throw Error("请添加动作");
  return a;
}
async function historyPage() {
  const { history = [] } = await api("history", { target: T, all: true });
  pop(
    "对话历史",
    row("stats", "使用分析", "查看收听、语音与 Token 统计") +
      '<input id="historyQuery" type="search" placeholder="搜索角色、问题或回答"><small>当前音箱 · 插件保留的 AI 问答，非全部小爱录音</small><div id="turns"></div>',
  );
  const render = () => {
    const q = $("#historyQuery").value.toLowerCase();
    $("#turns").innerHTML =
      history
        .filter((x) =>
          [x.role, x.user, x.assistant].join(" ").toLowerCase().includes(q),
        )
        .map(
          (x) =>
            "<article><small>" +
            e(x.role || "AI") +
            " · " +
            e(new Date(x.created_at).toLocaleString("zh-CN")) +
            "</small><b>" +
            e(x.user) +
            "</b><p>" +
            e(x.assistant || x.error || "暂无回答") +
            "</p></article>",
        )
        .join("") || "没有相关对话";
  };
  $("#historyQuery").oninput = render;
  render();
}
const extraActions = {
  jobs,
  history: historyPage,
  stats: statsPage,
  persona(i) {
    const r = D.prefs.roles[i] || { name: "", on: false };
    pop(
      i < 0 ? "新建角色" : "编辑角色",
      checkBox("enabled", "启用这个角色", r.on) +
        field("rname", "角色名 · 同时作为唤醒词", r.name) +
        field("rwords", "其他唤醒词 · 逗号分隔", r.words) +
        field("desc", "一句话介绍", r.desc) +
        '<label>性格与回答方式<textarea id="prompt" rows="8">' +
        e(r.prompt) +
        "</textarea></label>" +
        btn("savepersona:" + i, "保存", "primary"),
    );
  },
  savepersona: (i) =>
    savePrefs((p) => {
      p.roles[i < 0 ? p.roles.length : i] = {
        name: $("#rname").value.trim(),
        words: $("#rwords").value,
        desc: $("#desc").value,
        prompt: $("#prompt").value,
        on: $("#enabled").checked,
      };
    }),
  profile() {
    const p = D.prefs;
    pop(
      "孩子档案",
      "<small>仅用于角色对话，会随问题发送给模型。建议只填昵称和大致年龄，可随时留空清除。</small>" +
        field("child", "昵称", p.child) +
        field("age", "年龄段", p.age) +
        field("likes", "兴趣和偏好", p.likes) +
        btn("saveprofile", "保存", "primary"),
    );
  },
  saveprofile: () =>
    savePrefs((p) => {
      for (const k of ["child", "age", "likes"]) p[k] = $("#" + k).value.trim();
    }),
  budget() {
    const p = D.prefs;
    pop(
      "预算与用量",
      '<div class="panelnote">' +
        budgetText() +
        "</div>" +
        field("cap", "每月预算（元）· 0 为不限", p.budget, "number") +
        checkBox("stopAI", "达到预算后暂停新问答", p.stop) +
        field("turnsMax", "保留最近几轮（0–12）", p.turns, "number") +
        field("tokens", "回答 Token 上限（128–4096）", p.limit, "number") +
        "<h3>每百万 Token 单价（元）</h3>" +
        p.prices
          .map((x, i) =>
            field(
              "price" + i,
              ["输入 · 未命中", "输入 · 缓存命中", "输出"][i],
              x,
              "number",
            ),
          )
          .join("") +
        checkBox("offpeak", "工作日高峰外按半价估算", p.offpeak) +
        "<small>按北京时间周一到五 9–12、14–18 点计算高峰，未扣法定节假日。仅影响后续记录，缺失回执不计入预算，以账单为准。</small>" +
        btn("savebudget", "保存", "primary"),
    );
  },
  savebudget: () =>
    savePrefs((p) => {
      p.budget = +$("#cap").value;
      p.turns = +$("#turnsMax").value;
      p.limit = +$("#tokens").value;
      p.stop = $("#stopAI").checked;
      p.prices = [0, 1, 2].map((i) => +$("#price" + i).value);
      p.offpeak = $("#offpeak").checked;
    }),
  facet(i, key) {
    hub = false;
    facet = key;
    filterValue = "";
    playlist = key === "fav" ? 1 : 0;
    keyword = "";
    offset = 0;
    return show(1);
  },
  addstep() {
    $("#steps").insertAdjacentHTML(
      "beforeend",
      stepCard({ type: "sleep_timer" }),
    );
    updateStep($("#steps").lastChild);
  },
  delstep() {},
  savetrack: saveTrack,
  editjob: (i) => trackEditor(i, true),
  tagpick(i) {
    const tags = new Set(splitWords($("#songTags").value)),
      t = editor.tags[i];
    if (tags.has(t)) tags.delete(t);
    else tags.add(t);
    $("#songTags").value = [...tags].join("，");
    paintTags();
  },
  section(i) {
    section = sections[i];
    return statsPage();
  },
  dates() {
    range = $("#range").value;
    from = $("#from").value;
    to = $("#to").value;
    return statsPage();
  },
  async wanted(i) {
    await api("wanted", { word: missWords[i], add: true });
    return statsPage();
  },
  async forget(i) {
    await api("wanted", { word: missWords[i], add: false });
    return statsPage();
  },
  async alias(i) {
    const items = await api("catalog");
    pop(
      "绑定点播别名",
      "<b>" +
        e(missWords[i]) +
        '</b><select id="aliasTrack">' +
        options(items.map((x) => [x.id, x.title + " · " + x.artist])) +
        "</select>" +
        btn("savealias:" + i, "保存", "primary"),
    );
  },
  async savealias(i) {
    await api("label", {
      ids: [+$("#aliasTrack").value],
      aliases: missWords[i],
      append: true,
    });
    await api("wanted", { word: missWords[i], add: false });
    return statsPage();
  },
};

const sections = ["听过什么", "语音点播", "AI 用量"];
const clockText = (n) =>
  n < 60
    ? Math.round(n) + " 秒"
    : n < 3600
      ? Math.floor(n / 60) + " 分"
      : Math.floor(n / 3600) + " 时 " + Math.floor((n % 3600) / 60) + " 分";
const metrics = (items) =>
  '<div class="metrics">' +
  items
    .map(
      ([k, v]) =>
        "<div><small>" + k + "</small><strong>" + e(v) + "</strong></div>",
    )
    .join("") +
  "</div>";
function bars(name, data, fmt = (x) => x + " 次") {
  const max = Math.max(1, ...data.map((x) => x[1]));
  return (
    "<h3>" +
    name +
    "</h3>" +
    (data
      .map(
        ([k, n]) =>
          '<div><div class="bar"><span>' +
          e(k) +
          "</span><small>" +
          e(fmt(n)) +
          '</small></div><progress max="' +
          max +
          '" value="' +
          n +
          '"></progress></div>',
      )
      .join("") || "<small>这段时间还没有记录</small>")
  );
}
async function statsPage() {
  const cfg = await api("config");
  D.spent = cfg.spent;
  D.today = cfg.today;
  if (cfg.prefs) D.prefs = cfg.prefs;
  const end = range === "custom" ? to : D.today;
  const start =
    range === "custom"
      ? from
      : range === "month"
        ? end.slice(0, 7) + "-01"
        : new Date(Date.parse(end) - (+range - 1) * 86400000)
            .toISOString()
            .slice(0, 10);
  if (!start || !end || start > end) throw Error("请检查起止日期");
  const s = await api("stats", { start, end });
  let h =
    '<select id="range" aria-label="统计周期">' +
    options(
      [
        ["1", "今天"],
        ["7", "近 7 天"],
        ["30", "近 30 天"],
        ["month", "本月"],
        ["custom", "自定义日期"],
      ],
      range,
    ) +
    '</select><div class="dates" ' +
    (range === "custom" ? "" : "hidden") +
    ">" +
    field("from", "从", start, "date") +
    field("to", "至", end, "date") +
    btn("dates", "查看") +
    '</div><div class="rail">' +
    sections
      .map((x, i) => btn("section:" + i, x, x === section ? "primary" : ""))
      .join("") +
    "</div>";
  const totals = (list, key) => list.reduce((n, x) => n + (x[key] || 0), 0);
  const sum = (k) => totals(s.calls, k),
    n = sum("n"),
    count = totals(s.plays, "n");
  const titles = new Map(s.items.map((x) => [x.id, x]));
  if (section === sections[0]) {
    const songs = new Map(),
      daily = new Map(),
      types = new Map(),
      period = new Map();
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    for (const p of s.plays) {
      const x = titles.get(p.song);
      add(songs, p.song, p.n);
      add(daily, p.day, p.secs);
      add(types, splitWords(x?.tags || "")[0] || x?.genre || "未分类", p.secs);
      add(
        period,
        ["凌晨", "上午", "下午", "晚上"][Math.floor(p.hour / 6)],
        p.secs,
      );
    }
    const rank = [...songs].sort((a, b) => b[1] - a[1]);
    const silent = s.items.filter((x) => !songs.has(x.id));
    h +=
      metrics([
        ["估计收听", clockText(totals(s.plays, "secs"))],
        ["播放次数", count],
        ["AI 请求", n],
        ["已计费用估算", money(sum("cost"))],
      ]) +
      bars("每日收听", [...daily].sort().reverse(), clockText) +
      bars(
        "收听排行",
        rank
          .slice(0, 12)
          .map(([id, v]) => [titles.get(id)?.title || "已移除", v]),
      ) +
      bars("常听时段", [...period], clockText) +
      bars("内容分类 · 首个标签", [...types], clockText) +
      metrics([
        ["重复播放的内容", rank.filter((x) => x[1] > 1).length + " 条"],
        [
          "听完九成",
          count
            ? Math.round((100 * totals(s.plays, "done")) / count) + "%"
            : "—",
        ],
        ["当前曲库", s.items.length + " 条"],
        ["总时长", clockText(totals(s.items, "duration"))],
        [
          "音频占用",
          (totals(s.items, "file_size") / 1048576).toFixed(1) + " MB",
        ],
      ]) +
      "<details><summary>本期未听 · " +
      silent.length +
      " 条</summary>" +
      silent.map((x) => "<p>" + e(x.title) + "</p>").join("") +
      "</details><small>按插件播放器每 5 秒采样估计。短片段和暂停可能有误差，未包含小米原生播放。</small>";
  } else if (section === sections[1]) {
    const totalsByRoute = new Map();
    for (const x of s.routes)
      totalsByRoute.set(x.route, (totalsByRoute.get(x.route) || 0) + x.n);
    h +=
      bars(
        "指令去向",
        [...totalsByRoute].map(([k, v]) => [
          k === "miss" ? "未命中 · 交还小米" : routes[k] || k,
          v,
        ]),
      ) +
      "<small>交给小米仅表示插件未接管，无法确认小米是否完成操作。未命中关键词保留 90 天。</small><h3>想听但没找到</h3>";
    missWords = [
      ...new Set([
        ...s.wanted,
        ...s.routes.filter((x) => x.word).map((x) => x.word),
      ]),
    ];
    h +=
      missWords
        .map(
          (w, i) =>
            '<div class="panelnote"><b>' +
            e(w) +
            "</b> · " +
            (s.routes.find((x) => x.word === w)?.n || 0) +
            ' 次<div class="choices">' +
            btn("alias:" + i, "绑定别名") +
            (s.wanted.includes(w)
              ? btn("forget:" + i, "移出待补")
              : btn("wanted:" + i, "加入待补")) +
            "</div></div>",
        )
        .join("") || "<small>暂时没有待补内容</small>";
    h += btn("commands", "管理自定义口令");
  } else {
    h +=
      '<div class="panelnote">' +
      budgetText() +
      (D.prefs.budget
        ? '<progress max="' +
          D.prefs.budget +
          '" value="' +
          D.spent +
          '"></progress>'
        : "") +
      "</div>" +
      btn("budget", "调整预算与单价") +
      metrics([
        ["AI 请求", n],
        ["预估费用", money(sum("cost"))],
        ["输入 Token", sum("input")],
        ["输出 Token", sum("output")],
        ["其中缓存命中", sum("hit")],
        ["总 Token", sum("input") + sum("output")],
        ["平均耗时", n ? (sum("ms") / 1000 / n).toFixed(1) + " 秒" : "—"],
        ["未成功", n ? ((sum("errors") * 100) / n).toFixed(1) + "%" : "—"],
        ["每次会话平均轮数", n ? (n / sum("chats")).toFixed(1) : "—"],
        ["未回传用量", sum("unknown") + " 次"],
      ]) +
      bars(
        "角色使用",
        s.calls.map((x) => [
          x.role + " · " + x.model + " · " + money(x.cost),
          x.n,
        ]),
      ) +
      "<small>仅统计 Home 角色请求。" +
      sum("unpriced") +
      " 次未计费估算，取消也计入未成功。以实际账单为准。</small>" +
      btn("history", "查看对话历史");
  }
  pop(
    "使用分析",
    h + "<small>从 " + e(s.started) + " 开始记录 · 北京时间</small>",
  );
  $("#range").onchange = (ev) => {
    if (ev.target.value === "custom") $(".dates").hidden = false;
    else {
      range = ev.target.value;
      statsPage().catch(fail);
    }
  };
}

let editor;
function paintTags() {
  const set = new Set(splitWords($("#songTags").value));
  $("#suggest").innerHTML = editor.tags
    .map((t, i) =>
      btn(
        "tagpick:" + i,
        (set.has(t) ? "✓ " : "＋ ") + e(t),
        set.has(t) ? "chosen" : "",
      ),
    )
    .join("");
}
async function trackEditor(id, fresh) {
  const revAtOpen = rev,
    old = modal.firstElementChild,
    wasOpen = modal.open;
  const data = await api("track", { id });
  if (
    rev !== revAtOpen ||
    (wasOpen && (!modal.open || old !== modal.firstElementChild))
  )
    return;
  editor = data;
  curr = data.song;
  const { song: s, lists } = data;
  editor.tags = [
    ...new Set([
      ...(D.tagNames || []),
      ...data.tags,
      "绘本",
      "睡前故事",
      "儿歌",
      "英语",
      "科普",
    ]),
  ].slice(0, 12);
  const fav = lists.find((x) => x.id === 1);
  const cards = lists
    .filter((l) => l.id !== 1)
    .map(membershipCard)
    .join("");
  pop(
    fresh ? "上传完成 · 整理音频" : "编辑音频",
    '<div class="studio"><div class="songhead"><img alt="" src="api/art?song=1&id=' +
      id +
      '"><div><small>' +
      e((s.format || "音频").toUpperCase()) +
      "　·　" +
      duration(s.duration) +
      '</small><input id="songName" aria-label="曲目名称" placeholder="输入曲目名称" maxlength="180" value="' +
      e(s.title) +
      '"></div>' +
      (fav
        ? '<label class="heart"><input type="checkbox" aria-label="收藏" class="membership" value="1" ' +
          (fav.selected ? "checked" : "") +
          "><span>♥</span></label>"
        : "") +
      "</div>" +
      '<section><label>点播别名<input id="songAliases" maxlength="300" placeholder="例如，毛毛虫、小虫子" value="' +
      e(s.aliases) +
      '"></label><small id="sayPreview"></small>' +
      '<div class="bar"><b>标签</b>' +
      btn("editTag", "＋", "round", "新建标签") +
      '</div><label><input id="songTags" maxlength="300" placeholder="用逗号分隔，也可以点选下方标签" value="' +
      e(s.tags) +
      '"></label><div id="suggest"></div></section>' +
      '<section><div class="bar"><b>歌单</b>' +
      btn("editList", "＋", "round", "新建歌单") +
      '</div><div class="pickgrid">' +
      cards +
      "</div>" +
      (!fresh && playlist && lists.some((l) => l.id === playlist && l.selected)
        ? checkBox("pin", "移至当前歌单首位", false)
        : "") +
      '</section><section class="credit">' +
      field("songArtist", "作者 / 歌手", s.artist) +
      field("songAlbum", "专辑", s.album) +
      "</section>" +
      '<a class="download" download href="api/download?id=' +
      id +
      '">↓ 下载原始音频</a></div>' +
      btn("deleteTrack", "从曲库永久删除", "danger") +
      btn("savetrack", "保存", "primary"),
  );
  const preview = () => {
    $("#sayPreview").textContent =
      "可以说「小爱同学，放" +
      (splitWords($("#songAliases").value)[0] ||
        $("#songName").value.trim() ||
        "曲名") +
      "」 · 多个别名用逗号分开";
  };
  $("#songAliases").oninput = preview;
  $("#songName").oninput = preview;
  preview();
  $("#songName").onfocus = (ev) => ev.target.select();
  $("#songTags").oninput = paintTags;
  paintTags();
}
async function saveTrack() {
  const { song: s, lists } = editor;
  const fields = {
    title: $("#songName").value.trim(),
    artist: $("#songArtist").value.trim(),
    album: $("#songAlbum").value.trim(),
  };
  if (!fields.title) throw Error("请给音频起个名字");
  const aliases = splitWords($("#songAliases").value).join("，"),
    tags = splitWords($("#songTags").value).join("，");
  const selectedIds = new Set(
    [...modal.querySelectorAll(".membership:checked")].map((x) => +x.value),
  );
  const pin = $("#pin")?.checked;
  if (pin && !selectedIds.has(playlist)) throw Error("保留当前歌单才能置顶");
  const closeButton = modal.querySelector("[data-a=close]");
  closeButton.disabled = true;
  const pane = $(".studio");
  pane.inert = true;
  const block = (ev) => ev.preventDefault();
  modal.addEventListener("cancel", block);
  try {
    if (Object.keys(fields).some((k) => (s[k] || "") !== fields[k])) {
      await api("edit", { id: s.id, ...fields });
      Object.assign(s, fields);
      await api("catalog");
    }
    if (tags !== s.tags || aliases !== s.aliases) {
      await api("label", { ids: [s.id], tags, aliases });
      Object.assign(s, { tags, aliases });
    }
    for (const l of lists) {
      const add = selectedIds.has(l.id);
      if (add === l.selected) continue;
      await api(
        add ? "add" : "remove",
        add ? { id: l.id, ids: [s.id] } : { id: l.id, song: s.id },
      );
      l.selected = add;
    }
    if (pin) await api("move", { id: playlist, song: s.id, after: null });
    close();
    await init();
    toast("已保存曲目信息和歌单");
  } catch (err) {
    throw Error("未全部保存，可重试 · " + err.message);
  } finally {
    pane.inert = false;
    closeButton.disabled = false;
    modal.removeEventListener("cancel", block);
  }
}

let libTags = [],
  managerRows = [],
  managerKind,
  bulkItems = [];
async function deviceCommand(action) {
  const target = T;
  if (!target) throw Error("请选择音箱");
  await api("family", { target, op: action });
  if (T !== target) return;
  if (action === "halt") {
    P = { volume: P.volume, play_mode: P.play_mode };
    timer = {};
    player();
    $(".mini")?.remove();
  }
  toast(action === "halt" ? "已发送停止，已取消本次续播" : "已发送音箱控制");
  setTimeout(refresh, 1200);
  setTimeout(refresh, 5600);
}
function updateChosen() {
  const checked = modal.querySelectorAll(".pickrow input:checked");
  $("#selectedN").textContent =
    "已选 " +
    checked.length +
    " / " +
    modal.querySelectorAll(".pickrow").length;
  if ($("#selectionName")) $("#selectionName").hidden = checked.length !== 1;
}
function chooseRows(items, checked = false) {
  return (
    '<div class="bar pickbar"><b id="selectedN"></b>' +
    btn("markall", "全选 / 取消", "quiet") +
    '</div><div class="pickrows">' +
    items
      .map(
        (x, i) =>
          '<label class="pickrow"><input type="checkbox" ' +
          (checked ? "checked" : "") +
          ' value="' +
          i +
          '"><span>' +
          e(x.title || x.name) +
          "<small>" +
          e(
            x.title
              ? x.tags || x.artist || ""
              : (x.count ?? x.song_count) + " 首",
          ) +
          "</small></span></label>",
      )
      .join("") +
    "</div>"
  );
}
function bindChoices() {
  $(".pickrows").onchange = updateChosen;
  updateChosen();
}
function chosen(items) {
  const rows = [...modal.querySelectorAll(".pickrow input:checked")].map(
    (el) => items[+el.value],
  );
  if (!rows.length) throw Error("请先选择要操作的项目");
  return rows;
}
function manage(kind, id) {
  managerKind = kind;
  managerRows =
    kind !== "标签" ? personal().filter((l) => !id || l.id === id) : libTags;
  pop(
    "管理" + kind,
    "<small>选一个可以重命名，选多个可以批量删除。保留所有音频文件。</small>" +
      (managerRows.length
        ? '<div class="manageOps"><div id="selectionName" hidden><input id="newLabel" placeholder="输入新名称">' +
          btn("renameItem", "重命名") +
          "</div>" +
          btn("removeItems", "删除所选" + kind, "danger") +
          "</div>" +
          chooseRows(managerRows, !!id)
        : "暂时没有可管理的" + kind),
  );
  if (managerRows.length) bindChoices();
}
async function editGroup(remove) {
  const rows = chosen(managerRows),
    name = $("#newLabel").value.trim(),
    lists = managerKind !== "标签";
  if (
    !remove &&
    (!name || rows.length !== 1 || (!lists && /[，,、\n]/.test(name)))
  )
    throw Error("请选择一项并填写新名称");
  if (!remove && managerRows.some((x) => x.name === name))
    throw Error("名称已存在");
  const used =
    lists &&
    D.commands.some((c) =>
      c.actions?.some(
        (a) =>
          a.type === "play_playlist" && rows.some((r) => r.name === a.value),
      ),
    );
  if (
    !confirm(
      (remove ? "删除" : "重命名") +
        "「" +
        rows.map((x) => x.name).join("、") +
        "」" +
        (remove ? "" : "为「" + name + "」") +
        "？音频文件会保留。" +
        (used ? "相关语音规则也需要重新设置。" : ""),
    )
  )
    return;
  if (lists) {
    for (const x of rows)
      await api(remove ? "deleteList" : "renameList", {
        id: x.id,
        before: x.name,
        name,
      });
  } else
    await api("retag", {
      remove: rows.map((x) => x.name),
      rename: remove ? "" : name,
    });
  hub = lists;
  playlist = 0;
  facet = lists ? "" : "tags";
  filterValue = "";
  await init();
  toast(remove ? "已删除，音频已保留" : "已重命名");
}
function bulk() {
  bulkItems = batchPool;
  if (!bulkItems.length) throw Error("还没有可以整理的音频");
  const choices = [
    ["add", "加入歌单"],
    ["remove", "移出歌单"],
    ["plus", "添加标签"],
    ["minus", "移除标签"],
    ["clear", "清空标签"],
    ["delete", "批量删除音频"],
  ];
  pop(
    "批量整理",
    '<div class="bulkform"><div class="bulkTiles">' +
      choices
        .map(([key, label]) =>
          btn("bulkChoice:" + key, label, key === "delete" ? "danger" : ""),
        )
        .join("") +
      '</div><select hidden id="bulkAction" aria-label="批量操作">' +
      options(choices, !hub && playlist ? "remove" : "add") +
      '</select><div id="bulkParam"></div></div>' +
      chooseRows(bulkItems) +
      btn("savebulk", "应用", "primary"),
  );
  bindChoices();
  $("#bulkAction").onchange = () => {
    const k = $("#bulkAction").value;
    modal
      .querySelectorAll(".bulkTiles button")
      .forEach((el) =>
        el.classList.toggle("onChoice", el.dataset.a === "bulkChoice:" + k),
      );
    const apply = modal.querySelector("[data-a=savebulk]");
    apply.textContent = k === "delete" ? "删除" : "应用";
    apply.className = k === "delete" ? "primary red" : "primary";
    if (k === "delete") {
      $("#bulkParam").innerHTML =
        '<small class="warning">删除文件会同时从所有歌单移除。只想整理歌单，请选择“移出歌单”。</small>';
      return;
    }
    $("#bulkParam").innerHTML =
      k === "clear"
        ? "仅清空选中曲目的标签"
        : k === "plus"
          ? '<input id="extraTags" placeholder="输入标签，用逗号分隔">'
          : k === "minus"
            ? '<div class="choices">' +
              [...new Set(bulkItems.flatMap((x) => splitWords(x.tags || "")))]
                .map((t, i) => checkBox("minus" + i, e(t), false))
                .join("") +
              "</div>"
            : '<div class="bar"><select id="bulkList" aria-label="目标歌单">' +
              options(
                [
                  ...[...personal(), ...albums().filter((l) => l.id === 1)].map(
                    (l) => [l.id, l.name],
                  ),
                ],
                !hub && playlist ? playlist : undefined,
              ) +
              "</select>" +
              (k === "add" ? btn("bulkNew", "＋", "round", "新建歌单") : "") +
              "</div>";
  };
  $("#bulkAction").onchange();
}
async function applyBulk() {
  const rows = chosen(bulkItems),
    ids = rows.map((x) => x.id),
    action = $("#bulkAction").value;
  if (action === "delete") return confirmRemoval(rows);
  if (["add", "remove"].includes(action)) {
    const id = +$("#bulkList").value;
    if (!id) throw Error("请选择歌单");
    const exists = new Set((await api("members", { id })).ids || []);
    if (action === "add") {
      const append = ids.filter((i) => !exists.has(i));
      if (!append.length) throw Error("所选音频已经在这个歌单里");
      await api("add", { id, ids: append });
    } else {
      const drop = ids.filter((i) => exists.has(i));
      if (!drop.length) throw Error("所选音频都不在这个歌单里");
      if (
        !confirm(
          "从「" +
            D.lists.find((l) => l.id === id).name +
            "」移出 " +
            drop.length +
            " 首？文件仍在曲库中。",
        )
      )
        return;
      for (const song of drop) await api("remove", { id, song });
    }
  } else if (action === "clear") {
    if (!confirm("清空选中的 " + ids.length + " 首音频上的所有标签？")) return;
    await api("label", { ids, tags: "" });
  } else {
    const remove = [...modal.querySelectorAll("#bulkParam input:checked")].map(
        (x) => x.parentElement.textContent.trim(),
      ),
      add = $("#extraTags")?.value.trim() || "";
    if (!remove.length && !add) throw Error("请选择或填写标签");
    await api("retag", { ids, remove, add });
  }
  await init();
  toast("已更新所选曲目");
}
Object.assign(extraActions, {
  halt: () => deviceCommand("halt"),
  pauseNative: () => deviceCommand("pauseNative"),
  resumeNative: () => deviceCommand("resumeNative"),
  hub() {
    hub = true;
    playlist = offset = 0;
    facet = keyword = filterValue = "";
    return show(1);
  },
  pin(id) {
    const existing = pins(),
      pinned = existing.includes(id);
    localStorage.homePins = JSON.stringify(
      pinned ? existing.filter((i) => i !== id) : [id, ...existing],
    );
    close();
    toast(pinned ? "已取消首页置顶" : "已置顶到首页");
  },
  async heart(id) {
    const selected = favorites.has(id);
    if (selected) await api("remove", { id: 1, song: id });
    else await api("add", { id: 1, ids: [id] });
    if (selected) favorites.delete(id);
    else favorites.add(id);
    if (playlist === 1 && page === 1) return show(1);
    document
      .querySelectorAll('[data-a="heart:' + id + '"]')
      .forEach((x) => (x.outerHTML = favoriteButton(id)));
    toast(selected ? "已取消收藏" : "已收藏");
  },
  sortSongs() {
    sheet(
      "排序方式",
      [
        ["new", "最新上传"],
        ["name", "名称"],
        ["plays", "播放次数"],
      ]
        .map(([k, t]) => tap(k, t + (k === orderBy ? " ✓" : "")))
        .join(""),
      async (key) => {
        orderBy = key;
        offset = 0;
        tray.close();
        await show(1);
      },
    );
  },
  async recentPlay(id) {
    if (!T) throw Error("请选择音箱");
    if (P.is_playing && !confirm("切换到所选音频？")) return;
    await api("queue", {
      target: T,
      ids: [id],
      start: id,
      label: "最近播放",
      mode: P.play_mode || "order",
    });
    await show(0);
    setTimeout(refresh, 1000);
  },
  async nowQueue() {
    const data = await family("nowQueue");
    pop(
      "播放队列",
      data.songs?.length
        ? data.songs
            .map(
              (x, i) =>
                '<div class="row">' +
                (i === data.index ? ic(4) : i + 1) +
                "<div>" +
                e(x.title) +
                "</div></div>",
            )
            .join("")
        : "当前没有本地队列",
    );
  },
  manageLists: () => manage("歌单"),
  oneList: (i) => manage("歌单", i),
  manageTags: () => manage("标签"),
  removeItems: () => editGroup(true),
  renameItem: () => editGroup(false),
  markall() {
    const els = [...modal.querySelectorAll(".pickrow input")],
      next = els.some((x) => !x.checked);
    els.forEach((x) => (x.checked = next));
    updateChosen();
  },
  batch: bulk,
  savebulk: applyBulk,
  async unlist(i) {
    const song = tracks[i];
    if (
      !confirm(
        "把「" +
          song.title +
          "」从「" +
          selected().name +
          "」移出？音频仍保留在曲库。",
      )
    )
      return;
    await api("remove", { id: playlist, song: song.id });
    await init();
    toast("已从歌单移出");
  },
  async deleteTrack() {
    const { song } = editor;
    if (
      !confirm(
        "永久删除「" +
          song.title +
          "」？原音频文件和所有歌单中的这首歌都会删除，无法撤销。只想从歌单移出，请取消后取消勾选该歌单并保存。",
      )
    )
      return;
    await api("deleteTrack", { id: song.id, before: song.title });
    await init();
    toast("已从曲库删除");
  },
});

let groupValues = [];
const kinds = { list: "歌单", tag: "标签" };
const glyph = (path) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="' +
  path +
  '"/></svg>';
const loopShape =
  "M4 10V8a3 3 0 0 1 3-3h12l-3-3m3 3-3 3M20 14v2a3 3 0 0 1-3 3H5l3 3m-3-3 3-3";
const cycles = [
  ["order", "顺序播放", "M3 5h17M3 11h12M3 17h17m-4-4 4 4-4 4"],
  ["loop", "列表循环", loopShape],
  ["single", "单曲循环", loopShape + "M10 11l2-2v6"],
  [
    "random",
    "随机播放",
    "M3 6h3c4 0 8 12 12 12h3l-3-3m3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3l-3-3m3 3-3 3",
  ],
  ["singlePlay", "单曲播放", "M4 5v14l11-7zM20 5v14"],
];
function modeButton() {
  const x = cycles.find((x) => x[0] === P.play_mode) || cycles[0];
  return btn("cycleMode", glyph(x[2]), "iconMode", x[1] + "，点击切换");
}
function sleepButton() {
  return btn(
    "timer",
    glyph("M16 20a9 9 0 0 1-8-16 9 9 0 0 0 8 16ZM14 4h6l-6 6h6"),
    "iconMode" + (timer.active ? " lit" : ""),
    "睡眠定时",
  );
}
function membershipCard(l, i) {
  return (
    '<label class="pick"><input type="checkbox" class="membership" value="' +
    l.id +
    '" ' +
    (l.selected ? "checked" : "") +
    '><span class="sleeve shade' +
    (i % 4) +
    '">' +
    e([...l.name][0]) +
    "</span><span>" +
    e(l.name) +
    "<small>" +
    l.count +
    " 首</small></span><b>✓</b></label>"
  );
}
function collectionSection(lists) {
  const title = "歌单",
    create = "create";
  return (
    '<div class="bar shelfTitle"><h2>' +
    "我的歌单" +
    " <small>" +
    lists.length +
    '</small></h2><div class="choices">' +
    (lists.length ? btn("manageLists", "管理", "quiet") : "") +
    btn(create, "＋", "round", "新建" + title) +
    "</div></div>" +
    (lists.length
      ? '<div class="card libRows">' +
        lists
          .map(
            (l, i) =>
              '<div class="albumRow">' +
              btn(
                "list:" + l.id,
                (l.cover_url
                  ? '<img class="sleeve" alt="" src="api/art?id=' + l.id + '">'
                  : '<span class="sleeve shade' +
                    (i % 4) +
                    '">' +
                    ic(10) +
                    "</span>") +
                  "<div>" +
                  e(l.name) +
                  "<small>" +
                  l.song_count +
                  " 首</small></div>",
                "row",
              ) +
              (l.song_count
                ? btn("quickList:" + l.id, ic(4), "round", "播放歌单")
                : "") +
              "</div>",
          )
          .join("") +
        "</div>"
      : btn(create, "＋ 新建" + title, "emptyCreate"))
  );
}
const tray = document.createElement("dialog");
tray.id = "tray";
tray.setAttribute("aria-labelledby", "sheetName");
document.body.append(tray);
let trayAction,
  working = false;
function sheet(title, html, callback) {
  tray.innerHTML =
    '<div class="handle"></div><div class="bar"><h2 id="sheetName">' +
    e(title) +
    '</h2><button type="button" data-t="dismiss" aria-label="关闭">×</button></div><div class="sheetBody">' +
    html +
    '</div><div id="sheetError" role="alert"></div>';
  trayAction = callback;
  if (!tray.open) tray.showModal();
  tray.querySelector(".sheetBody").scrollTop = 0;
}
tray.oncancel = (ev) => {
  if (working) ev.preventDefault();
};
tray.onclick = async (ev) => {
  ev.stopPropagation();
  if (working) return;
  const b = ev.target.closest("[data-t]"),
    which = b?.dataset.t;
  if (
    which === "dismiss" ||
    (!b && ev.target === tray && ev.clientY < tray.getBoundingClientRect().top)
  ) {
    tray.close();
    return;
  }
  if (!b) return;
  working = true;
  b.disabled = true;
  $("#sheetError").textContent = "";
  try {
    await trayAction(which);
  } catch (x) {
    if (tray.open) $("#sheetError").textContent = x.message;
    else fail(x);
  } finally {
    working = false;
    b.disabled = false;
  }
};
const tap = (action, title, cls = "") =>
  '<button type="button" data-t="' +
  action +
  '" class="' +
  cls +
  '">' +
  title +
  "</button>";
function openTimer() {
  const hint = timer.active
    ? "剩余 " +
      (timer.mode === "songs"
        ? timer.remaining + " 首"
        : Math.ceil(timer.remaining / 60000) + " 分钟")
    : "到时停止当前播放";
  sheet(
    "睡眠定时",
    "<small>" +
      hint +
      '</small><div class="timegrid">' +
      [10, 15, 30, 45, 60, 90].map((v) => tap("m" + v, v + " 分钟")).join("") +
      '</div><div class="timegrid">' +
      [1, 2, 3]
        .map((v) => tap("s" + v, v === 1 ? "本首结束" : v + " 首后"))
        .join("") +
      "</div>" +
      tap("off", "取消定时", "wide"),
    async (a) => {
      await api("control", {
        target: T,
        action: "voice-commands/sleep-timer" + (a === "off" ? "/cancel" : ""),
        params:
          a === "off"
            ? {}
            : { mode: a[0] === "m" ? "time" : "songs", value: +a.slice(1) },
      });
      tray.close();
      toast(
        a === "off"
          ? "已取消定时"
          : "已设为" +
              a.slice(1) +
              (a[0] === "m" ? " 分钟后停止" : " 首后停止"),
      );
      await refresh();
    },
  );
}
function newCollection(kind, context = "hub", song = null) {
  const allowed =
    context === "editor" || context === "bulk"
      ? ["list"]
      : context === "editorTag"
        ? ["tag"]
        : Object.keys(kinds);
  const title = kinds[kind];
  const submit = song
    ? kind === "tag"
      ? "创建并标记"
      : "创建并加入"
    : "创建" + title;
  sheet(
    "新建" + title,
    (allowed.length > 1
      ? '<div class="sheetTabs">' +
        allowed
          .map((t) => tap(t, kinds[t], t === kind ? "current" : ""))
          .join("") +
        "</div>"
      : "") +
      "<label>" +
      title +
      '名称<input id="newCollection" autocomplete="off" maxlength="40" placeholder="' +
      { list: "例如，睡前故事", tag: "例如，恐龙" }[kind] +
      '"></label>' +
      (song ? "<small>将添加「" + e(song.title) + "」</small>" : "") +
      tap("done", submit, "primary wide"),
    async (a) => {
      if (a !== "done") return newCollection(a, context, song);
      const name = $("#newCollection").value.trim();
      if (!name) throw Error("请输入名称");
      if (kind === "tag") {
        if (splitWords(name).length !== 1 || splitWords(name)[0] !== name)
          throw Error("一次创建一个标签");
        await api("newtag", { name });
        D.tagNames = [...new Set([...(D.tagNames || []), name])];
        if (song) await api("retag", { ids: [song.id], add: name });
        if (context === "editorTag") {
          editor.tags = [...new Set([name, ...editor.tags])];
          $("#songTags").value = [
            ...new Set([...splitWords($("#songTags").value), name]),
          ].join("，");
          paintTags();
        }
      } else {
        if (D.lists.some((x) => x.name === name)) throw Error("已有同名歌单");
        const x = await api("create", { name });
        D.lists.push({ ...x, name, type: "normal", song_count: 0 });
        if (context === "editor") {
          const l = { id: x.id, name, count: 0, selected: false };
          editor.lists.push(l);
          $(".pickgrid").insertAdjacentHTML(
            "beforeend",
            membershipCard(l, editor.lists.length),
          );
          $(".pickgrid .pick:last-child input").checked = true;
        }
        if (context === "bulk")
          $("#bulkList").add(new Option(name, x.id, true, true));
        if (song) await api("add", { id: x.id, ids: [song.id] });
      }
      tray.close();
      if (["editor", "editorTag", "bulk"].includes(context)) {
        toast("已创建并选中，保存后加入");
        return;
      }
      await init();
      toast(song ? "已添加到「" + name + "」" : "已创建「" + name + "」");
    },
  );
  $("#newCollection").focus();
  $("#newCollection").onkeydown = (ev) => {
    if (ev.key === "Enter" && !ev.isComposing)
      tray.querySelector("[data-t=done]").click();
  };
}
async function collect(song) {
  const data = await api("track", { id: song.id });
  function render(kind) {
    const tags = [
      ...new Set([
        ...(D.tagNames || []),
        ...data.tags,
        ...splitWords(data.song.tags),
      ]),
    ];
    const items =
      kind === "tag"
        ? tags.map((name) => ({
            name,
            selected: splitWords(data.song.tags).includes(name),
          }))
        : data.lists.filter((l) => l.id !== 1);
    sheet(
      "添加到",
      '<small class="nowTitle">' +
        e(song.title) +
        '</small><div class="sheetTabs">' +
        Object.keys(kinds)
          .map((k) => tap(k, kinds[k], k === kind ? "current" : ""))
          .join("") +
        "</div>" +
        tap("new", "＋ 新建" + kinds[kind], "createRow") +
        items
          .map((l, i) =>
            tap(
              "use" + i,
              '<span class="sleeve shade' +
                (i % 4) +
                '">' +
                (kind === "tag" ? "#" : ic(10)) +
                "</span><span>" +
                e(l.name) +
                (kind === "tag" ? "" : "<small>" + l.count + " 首</small>") +
                "</span><strong>" +
                (l.selected ? "已加入" : "＋") +
                "</strong>",
              "chooseRow",
            ),
          )
          .join(""),
      async (a) => {
        if (a === "new") return newCollection(kind, "song", song);
        if (!a.startsWith("use")) return render(a);
        const l = items[+a.slice(3)];
        if (l.selected) throw Error("已添加，无需重复操作");
        if (kind === "tag") await api("retag", { ids: [song.id], add: l.name });
        else await api("add", { id: l.id, ids: [song.id] });
        tray.close();
        await init();
        toast("已添加到「" + l.name + "」");
      },
    );
  }
  render("list");
}
function confirmRemoval(rows) {
  const n = rows.length;
  sheet(
    "永久删除 " + n + " 首音频？",
    '<p>将删除原始文件，并从所有歌单中移除，无法撤销。</p><div class="removePreview">' +
      rows.map((x) => "<div>" + e(x.title) + "</div>").join("") +
      '</div><div class="bar">' +
      tap("dismiss", "取消", "wide") +
      tap("delete", "永久删除 " + n + " 首", "red wide") +
      "</div>",
    async () => {
      const errors = [];
      for (const [i, x] of rows.entries()) {
        tray.querySelector(".red").textContent = i + 1 + " / " + n;
        try {
          await api("deleteTrack", { id: x.id, before: x.title });
        } catch {
          errors.push(x.title);
        }
      }
      tray.close();
      await init();
      if (errors.length)
        pop(
          "未全部删除",
          "<p>已删除 " +
            (n - errors.length) +
            " 首。以下音频请刷新后核对。</p>" +
            errors.map(e).join("、"),
        );
      else toast("已删除 " + n + " 首音频");
    },
  );
}
Object.assign(extraActions, {
  bulkChoice(i, key) {
    $("#bulkAction").value = key;
    $("#bulkAction").onchange();
  },
  filter(i) {
    filterValue =
      i && groupValues[i - 1] !== filterValue ? groupValues[i - 1] : "";
    offset = 0;
    keyword = "";
    return show(1);
  },
  newtag: () => newCollection("tag"),
  openNew: () => newCollection("list"),
  editTag: () => newCollection("tag", "editorTag"),
  editList: () => newCollection("list", "editor"),
  bulkNew: () => newCollection("list", "bulk"),
  collect: (i) => collect(tracks[i]),
  async quickList(id) {
    if (P.is_playing && !confirm("切换到所选歌单？")) return;
    await control("play", {
      playlist_id: id,
      start_position: "first",
      play_mode: P.play_mode || "order",
    });
    await show(0);
  },
  async cycleMode() {
    const n =
      cycles[
        (Math.max(
          0,
          cycles.findIndex((x) => x[0] === P.play_mode),
        ) +
          1) %
          cycles.length
      ];
    if (!T) throw Error("请选择音箱");
    await api("mode", { target: T, mode: n[0] });
    P.play_mode = n[0];
    player();
    toast(n[1]);
  },
});
