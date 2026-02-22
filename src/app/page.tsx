"use client";

import React, { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Coupon, CouponStatus, fsCreateCouponsBatch, fsGetCoupon, fsListCoupons, fsRedeemCouponTx, fsVoidCouponTx } from "@/lib/couponStore";
import { Alert, Badge, Button, Card, CardContent, CardHeader, CardTitle, Divider, Input, Label, Switch, clsx } from "@/components/ui";

// 브랜드 컬러
const IRUN = {
  primary: "#21C4CA",
  deep: "#075F63",
  accent: "#F97316",
  bg: "#FBF9F6",
  ink: "#0B1220",
  muted: "#6B7280",
};

const STATUS = {
  UNUSED: "UNUSED",
  USED: "USED",
  VOID: "VOID",
} as const;

const COUPON_TYPES = [
  { value: "WELCOME", label: "WELCOME(신규)" },
  { value: "PROMOTION", label: "PROMOTION(프로모션)" },
  { value: "SEASONAL", label: "SEASONAL(시즌)" },
  { value: "BUNDLE", label: "BUNDLE(패키지)" },
  { value: "LOYALTY", label: "LOYALTY(단골)" },
  { value: "RETURN", label: "RETURN(재방문)" },
  { value: "EVENT", label: "EVENT(이벤트)" },
  { value: "PARTNER", label: "PARTNER(제휴)" },
  { value: "COMP", label: "COMP(보상)" },
  { value: "REVIEW", label: "REVIEW(후기)" },
  { value: "REFERRAL", label: "REFERRAL(추천)" },
];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function todayYYMMDD() {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  return `${yy}${mm}${dd}`;
}
function randomBase36(len = 6) {
  return Math.random().toString(36).slice(2).toUpperCase().slice(0, len);
}
function generateCode(prefix = "IRUN") {
  return `${prefix}-${todayYYMMDD()}-${randomBase36(6)}`;
}
function formatKST(date: Date) {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function statusBadge(status: CouponStatus) {
  if (status === STATUS.UNUSED) return <Badge variant="secondary">UNUSED</Badge>;
  if (status === STATUS.USED) return <Badge variant="ok">USED</Badge>;
  return <Badge variant="bad">VOID</Badge>;
}

function buildCouponText(c: Coupon) {
  const typeLabel = COUPON_TYPES.find((t) => t.value === c.type)?.label || c.type;
  return `[이룬환경 쿠폰]\n유형: ${typeLabel}\n혜택: ${c.benefit}\n코드: ${c.coupon_code}\n만료: ${formatKST(new Date(c.expiresAt))}\n\n현장 결제 전, 쿠폰을 보여주세요.`;
}

// ------------------------
// 쿠폰 이미지(PNG) 생성 (겹침 방지 / 여백 개선 / 1회 사용 배지 기울기 제거)
// ------------------------
function parseSizeLabel(label: string) {
  const [w0, h0] = String(label || "1080x1920").split("x");
  return { w: Number(w0) || 1080, h: Number(h0) || 1920 };
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function wrapTextSmart(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 3) {
  const raw = String(text || "");
  const wordMode = raw.includes(" ");
  const tokens = wordMode ? raw.split(" ") : Array.from(raw);

  const lines: string[] = [];
  let line = "";

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const candidate = wordMode ? (line ? `${line} ${token}` : token) : line + token;

    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
      continue;
    }
    lines.push(line);
    line = token;
    if (lines.length >= maxLines - 1) break;
  }
  if (line) lines.push(line);

  const used = Math.max(1, Math.min(lines.length, maxLines));
  for (let i = 0; i < used; i++) ctx.fillText(lines[i], x, y + i * lineHeight);
  return used;
}

function renderCouponPngDataUrl(coupon: Coupon, sizeLabel: string, stamp: boolean) {
  const { w, h } = parseSizeLabel(sizeLabel);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // spacing
  const gapS = Math.floor(h * 0.02);   // ~38
  const gapM = Math.floor(h * 0.03);   // ~58

  // BG
  ctx.fillStyle = IRUN.bg;
  ctx.fillRect(0, 0, w, h);

  // Header
  const headerH = Math.floor(h * 0.24);
  const grad = ctx.createLinearGradient(0, 0, w, headerH);
  grad.addColorStop(0, IRUN.deep);
  grad.addColorStop(1, IRUN.primary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, headerH);

  const sidePad = Math.floor(w * 0.08);

  // 1회 사용 배지(기울기 제거)
  const badgeW = Math.floor(w * 0.22);
  const badgeH = Math.floor(headerH * 0.16);
  const badgeX = w - sidePad - badgeW;
  const badgeY = Math.floor(headerH * 0.14);

  ctx.fillStyle = IRUN.accent;
  roundRect(ctx, badgeX, badgeY, badgeW, badgeH, Math.floor(badgeH / 2));
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.98)";
  ctx.font = `800 ${Math.floor(h * 0.018)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("1회 사용", badgeX + badgeW / 2, badgeY + badgeH / 2);

  // Brand
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(255,255,255,0.98)";
  ctx.font = `900 ${Math.floor(h * 0.046)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  const brandY = Math.floor(headerH * 0.44);
  ctx.fillText("이룬환경", sidePad, brandY);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `700 ${Math.floor(h * 0.02)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.fillText("모바일 쿠폰", sidePad, brandY + Math.floor(h * 0.06));

  // Card
  const cardX = Math.floor(w * 0.06);
  const cardY = Math.floor(headerH * 0.78);
  const cardW = Math.floor(w * 0.88);
  const cardH = Math.floor(h * 0.78);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.14)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "rgba(7,95,99,0.18)";
  ctx.lineWidth = 2;
  roundRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = IRUN.primary;
  roundRect(ctx, cardX + 20, cardY + 26, 16, cardH - 52, 12);
  ctx.fill();

  const innerX = cardX + 60;
  const rightPad = 44;
  const innerW = cardX + cardW - rightPad - innerX;

  let y = cardY + Math.floor(h * 0.06);

  // Type pill
  const typeLabel = COUPON_TYPES.find((t) => t.value === coupon.type)?.label || coupon.type;
  const pillH = Math.floor(h * 0.032);
  const pillW = Math.min(Math.floor(w * 0.56), innerW);

  ctx.fillStyle = "rgba(33,196,202,0.14)";
  roundRect(ctx, innerX, y, pillW, pillH, Math.floor(pillH / 2));
  ctx.fill();
  ctx.fillStyle = IRUN.deep;
  ctx.font = `800 ${Math.floor(h * 0.02)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(typeLabel, innerX + 18, y + pillH / 2);

  y += pillH + gapS;

  // Benefit
  ctx.fillStyle = IRUN.ink;
  ctx.textBaseline = "top";
  ctx.font = `900 ${Math.floor(h * 0.038)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  const lh = Math.floor(h * 0.052);
  const usedLines = wrapTextSmart(ctx, coupon.benefit, innerX, y, innerW, lh, 3);
  y += usedLines * lh + gapM;

  // Divider
  ctx.strokeStyle = "rgba(0,0,0,0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(cardX + cardW - rightPad, y);
  ctx.stroke();
  y += gapM;

  // Code label
  ctx.fillStyle = IRUN.muted;
  ctx.textBaseline = "top";
  ctx.font = `800 ${Math.floor(h * 0.017)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.fillText("쿠폰 코드", innerX, y);
  y += Math.floor(h * 0.032);

  // Code box
  const codeBoxH = Math.floor(h * 0.06);
  ctx.fillStyle = "rgba(7,95,99,0.08)";
  roundRect(ctx, innerX, y, innerW, codeBoxH, 22);
  ctx.fill();
  ctx.fillStyle = IRUN.deep;
  ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.floor(h * 0.03)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace`;
  ctx.fillText(coupon.coupon_code, innerX + 20, y + codeBoxH / 2);
  y += codeBoxH + gapS;

  // Exp
  ctx.fillStyle = IRUN.muted;
  ctx.textBaseline = "top";
  ctx.font = `700 ${Math.floor(h * 0.017)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.fillText(`만료: ${formatKST(new Date(coupon.expiresAt))}`, innerX, y);
  y += Math.floor(h * 0.05);

  // Notes
  ctx.fillStyle = "rgba(11,18,32,0.80)";
  ctx.font = `600 ${Math.floor(h * 0.016)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.fillText("• 현장 결제 전, 쿠폰을 보여주세요.", innerX, y);
  y += Math.floor(h * 0.026);
  ctx.fillText("• 사용완료 처리 시 재사용이 불가합니다.", innerX, y);

  // Footer
  ctx.fillStyle = "rgba(7,95,99,0.14)";
  ctx.font = `800 ${Math.floor(h * 0.015)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("IRUN ENV", cardX + cardW - rightPad, cardY + cardH - Math.floor(h * 0.03));
  ctx.textAlign = "left";

  // Stamp
  if (stamp && coupon.status !== STATUS.UNUSED) {
    const text = coupon.status === STATUS.USED ? "USED" : "VOID";
    ctx.save();
    ctx.translate(w * 0.52, h * 0.64);
    ctx.rotate(-Math.PI / 10);
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = coupon.status === STATUS.USED ? IRUN.accent : IRUN.deep;
    ctx.lineWidth = 18;
    ctx.font = `900 ${Math.floor(h * 0.12)}px system-ui, -apple-system, 'Noto Sans KR', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeText(text, 0, 0);
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = coupon.status === STATUS.USED ? IRUN.accent : IRUN.deep;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  return canvas.toDataURL("image/png");
}

export default function Page() {
  const [notice, setNotice] = useState<{ type: "ok" | "bad" | ""; title: string; desc: string }>({ type: "", title: "", desc: "" });
  const timer = useRef<number | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");

  const [tab, setTab] = useState<"create" | "redeem" | "history" | "image" | "settings">("create");

  // Create
  const [genType, setGenType] = useState("WELCOME");
  const [genBenefit, setGenBenefit] = useState("첫 이용 2만원 할인");
  const [genDays, setGenDays] = useState("30");
  const [genCount, setGenCount] = useState("20");
  const [genPrefix, setGenPrefix] = useState("IRUN");
  const [generated, setGenerated] = useState<Coupon[]>([]);

  // Redeem
  const [useCode, setUseCode] = useState("");
  const [useJobId, setUseJobId] = useState("");
  const [useMemo, setUseMemo] = useState("");
  const [found, setFound] = useState<Coupon | null>(null);

  // History
  const [filterStatus, setFilterStatus] = useState<"ALL" | CouponStatus>("ALL");
  const [filterType, setFilterType] = useState<"ALL" | string>("ALL");
  const [qCode, setQCode] = useState("");
  const [list, setList] = useState<Coupon[]>([]);

  // Image
  const [imgCode, setImgCode] = useState("");
  const [imgCoupon, setImgCoupon] = useState<Coupon | null>(null);
  const [imgSize, setImgSize] = useState("1080x1920");
  const [imgStamp, setImgStamp] = useState(true);
  const [imgDataUrl, setImgDataUrl] = useState("");

  function toast(type: "ok" | "bad", title: string, desc: string) {
    setNotice({ type, title, desc });
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice({ type: "", title: "", desc: "" }), 3500);
  }

  // Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setLoggedIn(!!u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  async function refresh() {
    const items = await fsListCoupons();
    setList(items);
  }

  useEffect(() => {
    if (loggedIn) refresh();
  }, [loggedIn]);

  async function handleCreateCoupons() {
    const count = Math.max(1, Math.min(500, Number(genCount || 0)));
    const days = Math.max(1, Math.min(365, Number(genDays || 0)));
    const prefix = (genPrefix || "IRUN").trim().toUpperCase();
    const benefit = genBenefit.trim() || "혜택";

    const now = Date.now();
    const exp = now + days * 86400000;

    const created: Coupon[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < count; i++) {
      // 충돌 방지: 같은 배치 내 중복만 막으면 충분(문서ID가 쿠폰코드)
      let code = "";
      for (let k = 0; k < 6; k++) {
        const c = generateCode(prefix);
        if (!seen.has(c)) {
          code = c;
          break;
        }
      }
      if (!code) continue;
      seen.add(code);

      created.push({
        coupon_code: code,
        type: genType,
        benefit,
        issuedAt: now,
        expiresAt: exp,
        status: "UNUSED",
        redeemedAt: 0,
        jobId: "",
        memo: "",
      });
    }

    try {
      await fsCreateCouponsBatch(created);
      setGenerated(created);
      toast("ok", "생성 완료", `${created.length}장 생성되었습니다.`);
      await refresh();
      if (created[0]?.coupon_code) setImgCode(created[0].coupon_code);
    } catch (e: any) {
      toast("bad", "생성 실패", String(e?.message || e));
    }
  }

  async function lookupCoupon(codeRaw: string) {
    const code = (codeRaw || "").trim();
    if (!code) return null;
    return await fsGetCoupon(code);
  }

  async function handleRedeem() {
    const code = useCode.trim();
    if (!code) return toast("bad", "입력 필요", "쿠폰코드를 입력해주세요.");
    try {
      const updated = await fsRedeemCouponTx(code, useJobId.trim(), useMemo.trim());
      setFound(updated);
      toast("ok", "처리 완료", "사용완료 처리되었습니다.");
      await refresh();
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (msg.includes("NOT_FOUND")) return toast("bad", "조회 실패", "쿠폰코드를 찾을 수 없습니다.");
      if (msg.includes("VOID")) return toast("bad", "불가", "VOID(폐기) 처리된 쿠폰입니다.");
      if (msg.includes("USED")) return toast("bad", "불가", "이미 사용된 쿠폰입니다.");
      if (msg.includes("EXPIRED")) return toast("bad", "불가", "만료된 쿠폰입니다.");
      return toast("bad", "실패", "처리 중 오류가 발생했습니다.");
    }
  }

  async function handleVoid(code: string) {
    const yes = window.confirm(`쿠폰을 VOID(폐기) 처리할까요?\n\n${code}`);
    if (!yes) return;
    try {
      await fsVoidCouponTx(code);
      toast("ok", "완료", "VOID 처리되었습니다.");
      await refresh();
    } catch (e: any) {
      const msg = String(e?.message || "");
      if (msg.includes("NOT_FOUND")) return toast("bad", "실패", "쿠폰코드를 찾을 수 없습니다.");
      if (msg.includes("USED_CANNOT_VOID")) return toast("bad", "불가", "이미 사용된 쿠폰은 VOID 처리할 수 없습니다.");
      return toast("bad", "실패", "VOID 처리 중 오류가 발생했습니다.");
    }
  }

  function filteredList() {
    const q = qCode.trim().toUpperCase();
    return list.filter((c) => {
      if (filterStatus !== "ALL" && c.status !== filterStatus) return false;
      if (filterType !== "ALL" && c.type !== filterType) return false;
      if (q && !c.coupon_code.toUpperCase().includes(q)) return false;
      return true;
    });
  }

  async function imageLoad() {
    const c = await lookupCoupon(imgCode);
    if (!c) {
      setImgCoupon(null);
      setImgDataUrl("");
      return toast("bad", "조회 실패", "쿠폰코드를 찾을 수 없습니다.");
    }
    setImgCoupon(c);
    setImgDataUrl("");
    toast("ok", "불러오기", `상태: ${c.status}`);
  }

  function imageGenerate() {
    if (!imgCoupon) return toast("bad", "쿠폰 없음", "먼저 쿠폰을 불러오세요.");
    const url = renderCouponPngDataUrl(imgCoupon, imgSize, imgStamp);
    if (!url) return toast("bad", "실패", "이미지 생성에 실패했습니다.");
    setImgDataUrl(url);
    toast("ok", "생성 완료", "미리보기가 생성되었습니다.");
  }

  function imageDownload() {
    if (!imgCoupon) return toast("bad", "쿠폰 없음", "먼저 쿠폰을 불러오세요.");
    const url = imgDataUrl || renderCouponPngDataUrl(imgCoupon, imgSize, imgStamp);
    if (!url) return toast("bad", "실패", "다운로드용 이미지 생성에 실패했습니다.");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${imgCoupon.coupon_code}_${imgSize}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("ok", "다운로드", "PNG 다운로드가 시작되었습니다.");
  }

  if (!authReady) return <div className="p-6">로딩 중...</div>;

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: IRUN.bg }}>
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>사장님 로그인</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label>이메일</Label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" />
            </div>
            <div className="space-y-2">
              <Label>비밀번호</Label>
              <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="********" />
            </div>
            <Button
              className="w-full"
              onClick={async () => {
                try {
                  await signInWithEmailAndPassword(auth, email, pw);
                } catch (e: any) {
                  toast("bad", "로그인 실패", "이메일/비밀번호를 확인해주세요.");
                }
              }}
            >
              로그인
            </Button>
            {notice.title ? <Alert title={notice.title} desc={notice.desc} type={notice.type === "bad" ? "bad" : notice.type === "ok" ? "ok" : "info"} /> : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-6" style={{ background: IRUN.bg }}>
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-2xl font-semibold">이룬환경 쿠폰 관리자 (Firebase)</div>
            <div className="text-sm text-slate-600">데이터는 Firestore에 저장됩니다. (폰 바꿔도 유지)</div>
          </div>
          <Button variant="outline" onClick={() => signOut(auth)}>로그아웃</Button>
        </div>

        {notice.title ? <Alert title={notice.title} desc={notice.desc} type={notice.type === "bad" ? "bad" : notice.type === "ok" ? "ok" : "info"} /> : null}

        {/* 탭 바 */}
        <div className="grid grid-cols-5 gap-2">
          {[
            ["create", "쿠폰 생성"],
            ["redeem", "쿠폰 사용 완료"],
            ["history", "내역"],
            ["image", "쿠폰 이미지"],
            ["settings", "설정"],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key as any)}
              className={clsx(
                "h-10 rounded-lg border text-sm font-semibold",
                tab === key ? "bg-white" : "bg-slate-100 hover:bg-slate-200"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 생성 */}
        {tab === "create" ? (
          <Card>
            <CardHeader>
              <CardTitle>버튼 1번으로 쿠폰 자동 생성</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>쿠폰 유형</Label>
                  <select
                    className="h-10 w-full rounded-lg border px-3 text-sm"
                    value={genType}
                    onChange={(e) => setGenType(e.target.value)}
                  >
                    {COUPON_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label>혜택 문구</Label>
                  <Input value={genBenefit} onChange={(e) => setGenBenefit(e.target.value)} placeholder="예: 첫 이용 2만원 할인" />
                </div>

                <div className="space-y-2">
                  <Label>유효기간(일)</Label>
                  <Input value={genDays} onChange={(e) => setGenDays(e.target.value)} inputMode="numeric" />
                </div>

                <div className="space-y-2">
                  <Label>생성 수량(최대 500)</Label>
                  <Input value={genCount} onChange={(e) => setGenCount(e.target.value)} inputMode="numeric" />
                </div>

                <div className="space-y-2">
                  <Label>코드 Prefix</Label>
                  <Input value={genPrefix} onChange={(e) => setGenPrefix(e.target.value)} placeholder="IRUN" />
                  <div className="text-xs text-slate-600">예: IRUN-260222-ABC123</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => handleCreateCoupons()}>쿠폰 생성</Button>
                <Button variant="secondary" onClick={() => refresh()}>내역 새로고침</Button>
              </div>

              <Divider />

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">방금 생성된 쿠폰</div>
                  <div className="text-xs text-slate-600">{generated.length}건</div>
                </div>

                {generated.length === 0 ? (
                  <div className="rounded-lg border bg-white p-4 text-sm text-slate-600">아직 생성된 쿠폰이 없습니다.</div>
                ) : (
                  <div className="space-y-2">
                    {generated.slice(0, 30).map((c) => (
                      <div key={c.coupon_code} className="rounded-lg border bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm">{c.coupon_code}</span>
                          {statusBadge(c.status)}
                          <Badge>{c.type}</Badge>
                        </div>
                        <div className="mt-1 text-sm">{c.benefit}</div>
                        <div className="mt-1 text-xs text-slate-600">만료: {formatKST(new Date(c.expiresAt))}</div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(buildCouponText(c))}>발송문구 복사</Button>
                          <Button size="sm" onClick={() => { setTab("redeem"); setUseCode(c.coupon_code); setFound(null); }}>사용처리로</Button>
                          <Button size="sm" variant="outline" onClick={() => { setTab("image"); setImgCode(c.coupon_code); setImgCoupon(c); setImgDataUrl(""); }}>이미지 만들기</Button>
                        </div>
                      </div>
                    ))}
                    {generated.length > 30 ? <div className="text-xs text-slate-600">표시는 30건까지만 보여드립니다.</div> : null}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* 사용 */}
        {tab === "redeem" ? (
          <Card>
            <CardHeader><CardTitle>현장 쿠폰 사용 완료 처리</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <Label>쿠폰코드</Label>
                  <Input value={useCode} onChange={(e) => setUseCode(e.target.value)} placeholder="IRUN-260222-ABC123" className="font-mono" />
                </div>
                <div className="flex items-end">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={async () => {
                      const c = await lookupCoupon(useCode);
                      setFound(c);
                      if (!c) toast("bad", "조회 실패", "쿠폰코드를 찾을 수 없습니다.");
                      else toast("ok", "조회 완료", `상태: ${c.status}`);
                    }}
                  >
                    조회
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label>작업/예약 ID(선택)</Label>
                  <Input value={useJobId} onChange={(e) => setUseJobId(e.target.value)} placeholder="예: 2026-02-22-001" />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>메모(선택)</Label>
                  <Input value={useMemo} onChange={(e) => setUseMemo(e.target.value)} placeholder="예: 주방후드 + 필터 2개" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => handleRedeem()} disabled={!useCode.trim()}>사용완료</Button>
                <Button variant="secondary" onClick={() => { setUseCode(""); setUseJobId(""); setUseMemo(""); setFound(null); }}>초기화</Button>
                <Button variant="outline" onClick={() => { if (!found?.coupon_code) return toast("bad","쿠폰 없음","먼저 조회를 해주세요."); setTab("image"); setImgCode(found.coupon_code); setImgCoupon(found); setImgDataUrl(""); }}>이 쿠폰 이미지로</Button>
              </div>

              <Divider />

              <div className="space-y-2">
                <div className="text-sm font-semibold">조회 결과</div>
                {!found ? (
                  <div className="rounded-lg border bg-white p-4 text-sm text-slate-600">쿠폰코드를 입력하고 조회를 누르세요.</div>
                ) : (
                  <div className="rounded-lg border bg-white p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{found.coupon_code}</span>
                      {statusBadge(found.status)}
                      <Badge>{found.type}</Badge>
                    </div>
                    <div className="mt-2 text-sm">혜택: {found.benefit}</div>
                    <div className="mt-1 text-xs text-slate-600">만료: {formatKST(new Date(found.expiresAt))}</div>
                    {found.status === "USED" && found.redeemedAt ? (
                      <div className="mt-2 text-xs text-slate-600">사용일시: {formatKST(new Date(found.redeemedAt))}</div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(buildCouponText(found))}>발송문구 복사</Button>
                      <Button size="sm" variant="danger" onClick={() => handleVoid(found.coupon_code)}>VOID(폐기)</Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* 내역 */}
        {tab === "history" ? (
          <Card>
            <CardHeader><CardTitle>발급 및 상태 내역</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-4">
                <div className="space-y-2">
                  <Label>상태</Label>
                  <select className="h-10 w-full rounded-lg border px-3 text-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as any)}>
                    <option value="ALL">전체</option>
                    <option value="UNUSED">UNUSED</option>
                    <option value="USED">USED</option>
                    <option value="VOID">VOID</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label>유형</Label>
                  <select className="h-10 w-full rounded-lg border px-3 text-sm" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                    <option value="ALL">전체</option>
                    {COUPON_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label>코드 검색</Label>
                  <Input value={qCode} onChange={(e) => setQCode(e.target.value)} placeholder="IRUN-" className="font-mono" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => refresh()}>새로고침</Button>
                <Button variant="outline" onClick={() => navigator.clipboard?.writeText(filteredList().map(buildCouponText).join("\n\n---\n\n"))}>
                  필터 결과 발송문구 일괄 복사
                </Button>
              </div>

              <Divider />

              <div className="rounded-xl border bg-white">
                <div className="grid grid-cols-12 gap-2 border-b px-3 py-2 text-xs text-slate-600">
                  <div className="col-span-4">코드</div>
                  <div className="col-span-2">유형</div>
                  <div className="col-span-2">상태</div>
                  <div className="col-span-2">만료</div>
                  <div className="col-span-2 text-right">액션</div>
                </div>

                {filteredList().length === 0 ? (
                  <div className="p-4 text-sm text-slate-600">표시할 내역이 없습니다.</div>
                ) : (
                  <div className="max-h-[520px] overflow-auto">
                    {filteredList().slice(0, 300).map((c) => (
                      <div key={c.coupon_code} className="grid grid-cols-12 gap-2 border-b px-3 py-2 text-sm">
                        <div className="col-span-4 font-mono text-xs md:text-sm">{c.coupon_code}</div>
                        <div className="col-span-2 text-xs md:text-sm">{c.type}</div>
                        <div className="col-span-2">{statusBadge(c.status)}</div>
                        <div className="col-span-2 text-xs md:text-sm">{formatKST(new Date(c.expiresAt))}</div>
                        <div className="col-span-2 flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(buildCouponText(c))}>복사</Button>
                          <Button size="sm" variant="outline" onClick={() => { setTab("image"); setImgCode(c.coupon_code); setImgCoupon(c); setImgDataUrl(""); }}>이미지</Button>
                        </div>
                      </div>
                    ))}
                    {filteredList().length > 300 ? <div className="p-3 text-xs text-slate-600">표시는 300건까지만 보여드립니다.</div> : null}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* 이미지 */}
        {tab === "image" ? (
          <Card>
            <CardHeader><CardTitle>쿠폰 이미지(PNG) 생성 · 다운로드</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <Label>쿠폰코드</Label>
                  <Input value={imgCode} onChange={(e) => setImgCode(e.target.value)} placeholder="IRUN-260222-ABC123" className="font-mono" />
                  <div className="text-xs text-slate-600">순서: 쿠폰 불러오기 → 이미지 생성 → 미리보기 확인 → 다운로드</div>
                </div>

                <div className="space-y-2">
                  <Label>이미지 사이즈</Label>
                  <select className="h-10 w-full rounded-lg border px-3 text-sm" value={imgSize} onChange={(e) => setImgSize(e.target.value)}>
                    <option value="1080x1920">1080x1920 (권장)</option>
                    <option value="720x1280">720x1280</option>
                    <option value="540x960">540x960</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 md:col-span-3">
                  <Switch checked={imgStamp} onChange={setImgStamp} />
                  <span className="text-sm">USED/VOID 스탬프 표시</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => imageLoad()}>쿠폰 불러오기</Button>
                <Button onClick={() => imageGenerate()}>이미지 생성</Button>
                <Button variant="secondary" onClick={() => imageDownload()}>PNG 다운로드</Button>
                <Button variant="outline" onClick={() => { setImgCoupon(null); setImgDataUrl(""); toast("ok","초기화","이미지 상태를 초기화했습니다."); }}>초기화</Button>
              </div>

              <Divider />

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold">선택된 쿠폰</div>
                    {imgCoupon ? statusBadge(imgCoupon.status) : null}
                  </div>
                  {!imgCoupon ? (
                    <div className="mt-3 text-sm text-slate-600">쿠폰을 불러오면 정보가 표시됩니다.</div>
                  ) : (
                    <div className="mt-3 space-y-2 text-sm">
                      <div className="font-mono">{imgCoupon.coupon_code}</div>
                      <div>유형: {imgCoupon.type}</div>
                      <div>혜택: {imgCoupon.benefit}</div>
                      <div className="text-slate-600">만료: {formatKST(new Date(imgCoupon.expiresAt))}</div>
                    </div>
                  )}
                </div>

                <div className="rounded-lg border bg-white p-4">
                  <div className="text-sm font-semibold">미리보기</div>
                  {!imgDataUrl ? (
                    <div className="mt-3 text-sm text-slate-600">이미지 생성 후 미리보기가 표시됩니다.</div>
                  ) : (
                    <div className="mt-3">
                      <img src={imgDataUrl} alt="coupon-preview" className="mx-auto w-full max-w-[320px] rounded-xl border" style={{ background: IRUN.bg }} />
                      <div className="mt-2 text-xs text-slate-600">선택한 사이즈({imgSize})의 PNG로 다운로드됩니다.</div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* 설정 */}
        {tab === "settings" ? (
          <Card>
            <CardHeader><CardTitle>설정</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Alert
                title="보안 안내"
                desc={`Firestore 보안 규칙에서 사장님 UID 1명만 허용해야 안전합니다.\n(예: request.auth.uid == "사장님_UID")`}
              />
              <div className="text-xs text-slate-600">
                운영 팁: 현장에서는 “쿠폰 사용 완료” 탭만 사용하시면 됩니다. (코드 입력 → 조회 → 사용완료)
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
