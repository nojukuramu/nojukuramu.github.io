/* ============================================================
   Bulong — Firebase, spoken over plain HTTPS

   The Firebase JS SDK would be the obvious choice, and it is ~500 KB of
   script for what this app does with it: sign in anonymously, run one query,
   read one document, commit one batch. Those four are each a single REST
   call, so they are made directly, here, in about two hundred lines. The app
   ships no SDK, nothing has to be vendored or kept up to date, and the
   service worker caches a tenth of what it otherwise would.

   Identity is Firebase Anonymous Auth: a random user id with no name, email
   or phone behind it. It exists so the security rules have something to
   count against (whispers per day, one report per person) and something to
   check "is this yours" against. The refresh token is kept in localStorage
   so the same phone stays the same anonymous person; clearing site data
   makes a new one.

   Local testing: on localhost, `window.BL_EMULATOR = {auth, firestore,
   projectId}` points every call at the Firebase emulators instead. It is
   ignored on any other host.
   ============================================================ */
BL.fire = (function () {
  "use strict";

  var cfg = BL_CONFIG.firebase;
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var emu = local && window.BL_EMULATOR ? window.BL_EMULATOR : null;
  var project = emu && emu.projectId ? emu.projectId : cfg.projectId;

  var AUTH = (emu ? emu.auth + "/" : "https://") + "identitytoolkit.googleapis.com/v1";
  var TOKEN = (emu ? emu.auth + "/" : "https://") + "securetoken.googleapis.com/v1";
  var ROOT = "projects/" + project + "/databases/(default)/documents";
  var FS = (emu ? emu.firestore : "https://firestore.googleapis.com") + "/v1/" + ROOT;

  var session = null;   // {uid, id, refresh, exp}
  var pending = null;   // one sign-in at a time, however many callers ask

  function FireError(status, message) {
    var e = new Error(message || status);
    e.status = status;
    return e;
  }

  function post(url, body, form) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" },
      body: form ? body : JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok) {
          var m = (j.error && j.error.message) || ("HTTP " + res.status);
          throw FireError(m.split(" ")[0], m);
        }
        return j;
      });
    });
  }

  function keep(s) {
    session = s;
    BL.store.set("session", s);
    return s;
  }

  function signUp() {
    return post(AUTH + "/accounts:signUp?key=" + cfg.apiKey, { returnSecureToken: true })
      .then(function (j) {
        return keep({ uid: j.localId, id: j.idToken, refresh: j.refreshToken,
                      exp: Date.now() + (+j.expiresIn || 3600) * 1000 });
      });
  }

  function refresh(s) {
    return post(TOKEN + "/token?key=" + cfg.apiKey,
                "grant_type=refresh_token&refresh_token=" + encodeURIComponent(s.refresh), true)
      .then(function (j) {
        return keep({ uid: j.user_id, id: j.id_token, refresh: j.refresh_token,
                      exp: Date.now() + (+j.expires_in || 3600) * 1000 });
      });
  }

  /* A token with at least a minute left, signing in or refreshing if not. */
  function token(force) {
    if (!force && session && session.exp - Date.now() > 60000) return Promise.resolve(session);
    if (pending) return pending;
    var saved = session || BL.store.get("session", null);
    pending = (saved && saved.refresh
      ? refresh(saved).catch(function (e) {
          // A refresh token can be revoked or the user deleted; anything but
          // a network failure means start over as a new anonymous person.
          if (e instanceof TypeError) throw e;
          return signUp();
        })
      : signUp()
    ).then(function (s) { pending = null; return s; },
           function (e) { pending = null; throw e; });
    return pending;
  }

  function call(method, path, body, retried) {
    return token(false).then(function (s) {
      return fetch(FS + path, {
        method: method,
        headers: { "Authorization": "Bearer " + s.id, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined
      });
    }).then(function (res) {
      if (res.status === 401 && !retried) {
        return token(true).then(function () { return call(method, path, body, true); });
      }
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok) {
          var err = j && (Array.isArray(j) ? j[0] && j[0].error : j.error) || {};
          throw FireError(err.status || ("HTTP_" + res.status), err.message);
        }
        return j;
      });
    });
  }

  /* ---------------------------------------------------------
     Values. Firestore's REST shape wraps every value in its type.
     A Date is a timestamp; an integer is an integer; anything else numeric
     is a double. Timestamps come back as milliseconds.
     --------------------------------------------------------- */
  function enc(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (typeof v === "boolean") return { booleanValue: v };
    if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === "string") return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
    return { mapValue: { fields: encFields(v) } };
  }

  function encFields(o) {
    var out = {};
    Object.keys(o).forEach(function (k) { out[k] = enc(o[k]); });
    return out;
  }

  function dec(v) {
    if (!v) return null;
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return Number(v.integerValue);
    if ("doubleValue" in v) return Number(v.doubleValue);
    if ("timestampValue" in v) return Date.parse(v.timestampValue);
    if ("booleanValue" in v) return v.booleanValue;
    if ("nullValue" in v) return null;
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
    if ("mapValue" in v) return decFields(v.mapValue.fields || {});
    return null;
  }

  function decFields(f) {
    var out = {};
    Object.keys(f || {}).forEach(function (k) { out[k] = dec(f[k]); });
    return out;
  }

  function docOut(d) {
    var o = decFields(d.fields);
    o.id = d.name.slice(d.name.lastIndexOf("/") + 1);
    return o;
  }

  function name(col, id) { return ROOT + "/" + col + "/" + id; }

  /* ---------------------------------------------------------
     Writes, for commit(). `now` lists fields the server stamps with its own
     clock — the rules compare them to request.time, which a phone's clock
     cannot be trusted to match.
     --------------------------------------------------------- */
  var W = {
    create: function (col, id, fields, now) {
      return stamp({ update: { name: name(col, id), fields: encFields(fields) },
                     currentDocument: { exists: false } }, now);
    },
    /* Only the named fields change; everything else on the document stays
       exactly as the server has it. `inc` lists fields to add one to,
       on the server, whatever they are by then. */
    patch: function (col, id, fields, now, inc) {
      var w = stamp({ update: { name: name(col, id), fields: encFields(fields) },
                      updateMask: { fieldPaths: Object.keys(fields) },
                      currentDocument: { exists: true } }, now);
      (inc || []).forEach(function (f) {
        (w.updateTransforms = w.updateTransforms || []).push({ fieldPath: f, increment: { integerValue: "1" } });
      });
      return w;
    },
    increment: function (col, id, field) {
      return W.patch(col, id, {}, null, [field]);
    },
    remove: function (col, id) { return { "delete": name(col, id) }; }
  };

  function stamp(w, now) {
    if (now && now.length) {
      w.updateTransforms = now.map(function (f) { return { fieldPath: f, setToServerValue: "REQUEST_TIME" }; });
    }
    return w;
  }

  return {
    signIn: function () { return token(false).then(function (s) { return s.uid; }); },
    uid: function () { return session ? session.uid : null; },

    /* Documents in `col` where `field` is one of `values`. */
    whereIn: function (col, field, values, limit) {
      return call("POST", ":runQuery", {
        structuredQuery: {
          from: [{ collectionId: col }],
          where: { fieldFilter: { field: { fieldPath: field }, op: "IN", value: enc(values) } },
          limit: limit
        }
      }).then(function (rows) {
        return (rows || []).filter(function (r) { return r.document; })
                           .map(function (r) { return docOut(r.document); });
      });
    },

    /* One document, or null if it is not there. Asked as a batchGet of
       one, which answers "missing" as data where a plain GET answers 404 —
       and a 404 is a red line in the console for something that is not an
       error (a first whisper has no quota yet). */
    get: function (col, id) {
      return call("POST", ":batchGet", { documents: [name(col, id)] }).then(function (rows) {
        var r = rows && rows[0];
        return r && r.found ? docOut(r.found) : null;
      });
    },

    /* All or nothing: the rules see every write of the batch together. */
    commit: function (writes) {
      return call("POST", ":commit", { writes: writes });
    },

    W: W,
    enc: enc, dec: dec, encFields: encFields, decFields: decFields,
    emulated: !!emu
  };
})();
