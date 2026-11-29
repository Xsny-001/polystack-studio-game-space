/* ============================================================
   像素足球 · 联机适配层
   ------------------------------------------------------------
   依赖：window.P2P、window.__FOOTBALL__
   主机跑完整物理并广播快照；客机只上行输入、下行套用快照。
   ============================================================ */

(function (global) {
  "use strict";

  function F() {
    return global.__FOOTBALL || null;
  }

  var started = false;
  var joining = false;
  var status = document.getElementById("netStatus");

  function paint(t) {
    if (!status) return;
    if (!t) {
      status.hidden = true;
      return;
    }
    status.hidden = false;
    status.textContent = t;
  }

  function mountChat() {
    if (!global.Chat) return;
    global.Chat.mount({
      title: "像素足球",
      offsetBottom: global.matchMedia("(pointer: coarse)").matches ? 76 : 20
    });
    global.Chat.setOnline(global.P2P.peerCount);
  }

  function connect() {
    if (joining || started) return;
    if (!global.P2P) return;
    joining = true;
    paint("正在连接联机服务器…");

    global.P2P.enter("football", {
      onStatus: function (s, detail) {
        if (s === "signaling" || s === "searching") paint("正在寻找对手…");
        else if (s === "error") paint("连接失败，可继续单机对战");
        else if (detail === "lonely") paint("一直没连上对手 · 若对方也进了房间，可能是网络限制（换 Wi-Fi/关代理再试）");
      },

      onReady: function (r) {
        joining = false;
        started = true;
        paint(
          r.isHost
            ? "房间已建好，等对手进来 · 你控蓝队"
            : "已加入房间 · 你控红队"
        );
        mountChat();
        /* 联机等待期间点「开球」不会连累对方，但要提醒当前是单机 */
        var sb = document.getElementById("startBtn");
        if (sb && !sb.__netBound) {
          sb.__netBound = true;
          sb.addEventListener(
            "click",
            function () {
              if (!global.P2P.peerCount) paint("还没匹配到对手 · 现在开球是单机对局");
            },
            true
          );
        }
      },

      onPeerJoin: function () {
        var fo = F();
        if (!fo || !fo.net) return;
        fo.net.startOnline(!!global.P2P.isHost);
        paint("对手已就位 · 比赛开始");
        if (global.Chat) global.Chat.setOnline(global.P2P.peerCount);
      },

      onPeerLeave: function () {
        paint("对手已离开，可刷新页面重新匹配");
        if (global.Chat) global.Chat.setOnline(global.P2P.peerCount);
      },

      onMessage: function (msg) {
        var fo = F();
        if (!fo || !fo.net || !msg) return;
        if (msg.t === "in") fo.net.applyInput(msg.d);
        else if (msg.t === "snap") fo.net.applySnap(msg.d);
      },

      onError: function (e) {
        joining = false;
        paint("连接失败：" + ((e && e.message) || "未知错误"));
      }
    })
      .then(function () {
        joining = false;
      })
      .catch(function (e) {
        joining = false;
        if (e && e.code === "auth") {
          paint("未登录，当前为单机模式");
          return;
        }
        var fo = F();
        if (fo && fo.net && fo.net.stopOnline) fo.net.stopOnline();
        paint("联机不可用，已回到单机");
      });
  }

  if (!global.P2P) {
    paint("联机组件未加载");
    return;
  }

  var btn = document.getElementById("onlineBtn");
  if (btn) {
    btn.addEventListener("click", function () {
      if (started) return;
      global.P2P.requireAuth()
        .then(function (ok) {
          if (ok) connect();
        })
        .catch(function () {});
    });
  }
})(window);
