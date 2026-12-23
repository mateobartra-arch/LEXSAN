const { reserveWithRetry } = require("../assets/js/sequence-retry.mjs");
const { test, before, after } = require("node:test");
const fs = require("node:fs");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { Bytes, deleteDoc, doc, setDoc, getDoc, runTransaction, serverTimestamp } = require("firebase/firestore");
let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-lexsan",
    firestore: { rules: fs.readFileSync("firestore.rules", "utf8") },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/admin"), {
      organization: "lexsan",
      active: true,
      role: "gerencia",
    });
    await setDoc(doc(db, "users/tech"), {
      organization: "lexsan",
      active: true,
      role: "tecnico",
    });
    await setDoc(doc(db, "users/outsider"), {
      organization: "other",
      active: true,
      role: "gerencia",
    });
    await setDoc(doc(db, "organizations/lexsan/clients/12345678"), {
      payload: { id: "12345678", name: "Cliente" },
      revision: 1,
    });
  });
});
after(async () => env?.cleanup());
test("anonymous and other organization cannot read clients", async () => {
  for (const ctx of [
    env.unauthenticatedContext(),
    env.authenticatedContext("outsider"),
  ])
    await assertFails(
      getDoc(doc(ctx.firestore(), "organizations/lexsan/clients/12345678")),
    );
});
test("active office member can read; technician cannot change clients", async () => {
  await assertSucceeds(
    getDoc(
      doc(
        env.authenticatedContext("admin").firestore(),
        "organizations/lexsan/clients/12345678",
      ),
    ),
  );
  await assertFails(
    setDoc(
      doc(
        env.authenticatedContext("tech").firestore(),
        "organizations/lexsan/clients/12345678",
      ),
      {
        payload: { id: "12345678", name: "Changed" },
        revision: 2,
        updatedBy: "tech",
        updatedAt: serverTimestamp(),
      },
    ),
  );
});
test("a user cannot grant themselves management permissions", async () => {
  await assertFails(
    setDoc(doc(env.authenticatedContext("tech").firestore(), "users/tech"), {
      organization: "lexsan",
      active: true,
      role: "gerencia",
    }),
  );
});
test("two office sessions reserve different quote numbers", async () => {
  async function reserve(db) {
    const ref = doc(db, "organizations/lexsan/settings/quoteSequence");
    return runTransaction(db, async tx => {
      const snapshot = await tx.get(ref);
      const last = (snapshot.data()?.last || 0) + 1;
      tx.set(ref, { last });
      return last;
    });
  }
  const numbers = await Promise.all([
    reserve(env.authenticatedContext("admin").firestore()),
    reserve(env.authenticatedContext("admin").firestore()),
  ]);
  require("node:assert/strict").deepEqual(numbers.sort(), [1, 2]);
  await assertFails(reserve(env.authenticatedContext("tech").firestore()));
});
test("private quote catalogue and client sequences require office access", async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),"organizations/lexsan/settings/quoteLibrary"),{templates:[{label:"Privado"}],bankAccounts:[]});
  });
  const path="organizations/lexsan/settings/quoteLibrary";
  for(const ctx of [env.unauthenticatedContext(),env.authenticatedContext("outsider"),env.authenticatedContext("tech")])
    await assertFails(getDoc(doc(ctx.firestore(),path)));
  const admin=env.authenticatedContext("admin").firestore();
  await assertSucceeds(getDoc(doc(admin,path)));
  await assertSucceeds(setDoc(doc(admin,path),{templates:[{label:"Privado"}],bankAccounts:[{bank:"Prueba"}]}));
  await assertFails(setDoc(doc(admin,path),{templates:[],bankAccounts:[]}));
  const sequence=doc(admin,"organizations/lexsan/quoteSequences/12345678-2026");
  await assertSucceeds(setDoc(sequence,{last:30}));
  await assertFails(setDoc(sequence,{last:29}));
  await Promise.all([1,2].map(()=>{ const session=env.authenticatedContext("admin").firestore(); const ref=doc(session,"organizations/lexsan/quoteSequences/12345678-2026"); return reserveWithRetry(()=>runTransaction(session,async tx=>{
    const d=await tx.get(ref);tx.set(ref,{last:d.data().last+1});
  }));}));
  if((await getDoc(sequence)).data().last!==32) throw Error("Sequence collision");
});
test("inventory photos: office creates small images, members read, nobody changes them", async () => {
  const photo = (uid, size) => ({ image: Bytes.fromUint8Array(new Uint8Array(size)), createdBy: uid, createdAt: serverTimestamp() });
  const at = (uid, id) => doc(env.authenticatedContext(uid).firestore(), "organizations/lexsan/inventoryPhotos/" + id);
  await assertSucceeds(setDoc(at("admin", "a"), photo("admin", 150000)));
  await assertFails(setDoc(at("admin", "b"), photo("admin", 400001)));
  await assertFails(setDoc(at("tech", "c"), photo("tech", 1000)));
  await assertFails(setDoc(at("outsider", "d"), photo("outsider", 1000)));
  await assertSucceeds(getDoc(at("tech", "a")));
  await assertFails(getDoc(at("outsider", "a")));
  await assertFails(setDoc(at("admin", "a"), photo("admin", 1000)));
  await assertFails(deleteDoc(at("admin", "a")));
});
test("suppliers: only the office reads and writes, with revisions", async () => {
  const at = (uid) => doc(env.authenticatedContext(uid).firestore(), "organizations/lexsan/suppliers/gases");
  const record = (uid, revision, extra = {}) => ({
    payload: { id: "gases", name: "GASES", category: "Soldadura y gases", buys: [{ d: "2026-11-02", a: "ARGON", q: 1, p: 37 }], ...extra },
    revision, updatedBy: uid, updatedAt: serverTimestamp(),
  });
  await assertFails(setDoc(at("tech"), record("tech", 1)));
  await assertFails(setDoc(at("outsider"), record("outsider", 1)));
  await assertFails(setDoc(at("admin"), record("admin", 1, { extra: true })));
  await assertFails(setDoc(at("admin"), record("admin", 1, { name: "" })));
  await assertSucceeds(setDoc(at("admin"), record("admin", 1)));
  await assertFails(setDoc(at("admin"), record("admin", 1)));
  await assertSucceeds(setDoc(at("admin"), record("admin", 2, { ruc: "20123456789" })));
  await assertSucceeds(getDoc(at("admin")));
  await assertFails(getDoc(at("tech")));
  await assertFails(deleteDoc(at("admin")));
});
test("purchases: 20 columns, only the office; the history is loaded once", async () => {
  const at = (uid, path) => doc(env.authenticatedContext(uid).firestore(), "organizations/lexsan/" + path);
  const record = (uid, revision, extra = {}) => ({ payload: { id: "c1", b: "alex", v: Array(20).fill(""), at: "2026-12-23T00:00:00Z", n: 0, ...extra }, revision, updatedBy: uid, updatedAt: serverTimestamp() });
  await assertFails(setDoc(at("tech", "purchases/c1"), record("tech", 1)));
  await assertFails(setDoc(at("admin", "purchases/c1"), record("admin", 1, { v: Array(19).fill("") })));
  await assertFails(setDoc(at("admin", "purchases/c1"), record("admin", 1, { b: "otro" })));
  await assertSucceeds(setDoc(at("admin", "purchases/c1"), record("admin", 1)));
  await assertFails(setDoc(at("admin", "purchases/c1"), record("admin", 1)));
  await assertSucceeds(setDoc(at("admin", "purchases/c1"), record("admin", 2, { ruc: "20123456789", doc: "x" })));
  await assertFails(getDoc(at("tech", "purchases/c1")));
  await assertFails(deleteDoc(at("admin", "purchases/c1")));
  // Una factura de 60 líneas se guarda en una sola transacción.
  const session = env.authenticatedContext("admin").firestore();
  await assertSucceeds(runTransaction(session, async tx => {
    for (let i = 0; i < 60; i++) tx.set(doc(session, "organizations/lexsan/purchases/m" + i), record("admin", 1, { id: "m" + i, n: i }));
  }));
  const history = uid => ({ data: Bytes.fromUint8Array(new Uint8Array(90000)), createdBy: uid, createdAt: serverTimestamp() });
  await assertFails(setDoc(at("tech", "purchaseHistory/base"), history("tech")));
  await assertFails(setDoc(at("admin", "purchaseHistory/otro"), history("admin")));
  await assertSucceeds(setDoc(at("admin", "purchaseHistory/base"), history("admin")));
  await assertFails(setDoc(at("admin", "purchaseHistory/base"), history("admin")));
  await assertSucceeds(getDoc(at("admin", "purchaseHistory/base")));
  await assertFails(getDoc(at("tech", "purchaseHistory/base")));
  await assertFails(deleteDoc(at("admin", "purchaseHistory/base")));
});
