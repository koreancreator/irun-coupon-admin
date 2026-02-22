import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

export type CouponStatus = "UNUSED" | "USED" | "VOID";

export type Coupon = {
  coupon_code: string;
  type: string;
  benefit: string;
  issuedAt: number;   // ms
  expiresAt: number;  // ms
  status: CouponStatus;
  redeemedAt?: number; // ms
  jobId?: string;
  memo?: string;
};

export async function fsGetCoupon(code: string) {
  const ref = doc(db, "coupons", code);
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as Coupon) : null;
}

export async function fsListCoupons() {
  const q = query(collection(db, "coupons"), orderBy("issuedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Coupon);
}

export async function fsCreateCouponsBatch(coupons: Coupon[]) {
  const batch = writeBatch(db);
  for (const c of coupons) {
    const ref = doc(db, "coupons", c.coupon_code);
    batch.set(ref, c);
  }
  await batch.commit();
}

export async function fsRedeemCouponTx(code: string, jobId: string, memo: string) {
  const ref = doc(db, "coupons", code);
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("NOT_FOUND");

    const c = snap.data() as Coupon;

    if (c.status === "VOID") throw new Error("VOID");
    if (c.status === "USED") throw new Error("USED");
    if (c.expiresAt < Date.now()) throw new Error("EXPIRED");

    const patched: Partial<Coupon> = {
      status: "USED",
      redeemedAt: Date.now(),
      jobId: jobId || "",
      memo: memo || "",
    };

    tx.update(ref, patched);
    return { ...c, ...patched } as Coupon;
  });
}

export async function fsVoidCouponTx(code: string) {
  const ref = doc(db, "coupons", code);
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("NOT_FOUND");
    const c = snap.data() as Coupon;
    if (c.status === "USED") throw new Error("USED_CANNOT_VOID");
    tx.update(ref, { status: "VOID" });
    return { ...c, status: "VOID" as const };
  });
}

export async function fsForceVoidCoupon(code: string) {
  // (예외) 트랜잭션 없이 VOID만 찍는 함수. 기본 UI에서는 tx 사용.
  const ref = doc(db, "coupons", code);
  await updateDoc(ref, { status: "VOID" });
}
