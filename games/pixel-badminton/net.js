/* ============================================================
   像素羽毛球 · 竞技版 —— 联机适配层
   ------------------------------------------------------------
   依赖：window.P2P、window.__BADMIN.net
   主机跑完整物理并广播快照；客机上行输入、下行套用快照。
   ============================================================ */

(function (global) {
  "use strict";

  function B() {
    return global.__BADMIN || null;
  }

  var joining = false;
  var started = false;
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

  function begin(isHost) {
    var b = B();
    if (!b || !b.net) return;
    if (started) return;
    started = true;
    b.net.start(isHost);
    paint("对手已就位 · 比赛开始");
  }

  function connect() {
    if (joining || started) return;
    if (!global.P2P) return;
    joining = true;
    paint("正在连接联机服务器…");

    global.P2P.enter("badminton", {
      onStatus: function (s, detail) {
        if (s === "signaling" || s === "searching") paint("正在寻找对手…");
        else if (s === "error") paint("连接失败，可继续单机对战");
        else if (detail === "lonely") paint("一直没连上对手 · 若对方也进了房间，可能是网络限制（换 Wi-Fi/关代理再试）");
      },

      onReady: function (r) {
        joining = false;
        paint(
          r.isHost
            ? "房间已建好，等对手进来 · 你控左场（P1）"
            : "已加入房间 · 你控右场（P2）"
        );
        /* 联机等待期间点 START 只是开单机，提醒一下别误会 */
        var sb = document.getElementById("startBtn");
        if (sb && !sb.__netBound) {
          sb.__netBound = true;
          sb.addEventListener(
            "click",
            function () {
              if (!global.P2P.peerCount) paint("还没匹配到对手 · 现在开始是单机对局");
            },
            true
          );
        }
        // 有时对手比 ready 先到
        if (global.P2P.peerCount >= 1) begin(!!global.P2P.isHost);
      },

      onPeerJoin: function () {
        begin(!!global.P2P.isHost);
      },

      onPeerLeave: function () {
        paint("对手已离开，可刷新页面重新匹配");
      },

      onMessage: function (msg) {
        var b = B();
        if (!b || !b.net || !msg) return;
        if (msg.t === "inp") b.net.applyInput(msg.d);
        else if (msg.t === "snap") b.net.applySnap(msg.d);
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
      if (started || joining) return;
      global.P2P.requireAuth()
        .then(function (ok) {
          if (ok) connect();
        })
        .catch(function () {});
    });
  }
})(window);
