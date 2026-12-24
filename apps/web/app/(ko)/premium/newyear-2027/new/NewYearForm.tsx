"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { WhoRows } from "@/components/premium/WhoRows";
import p from "@/components/premium/premiumForm.module.css";
import { SajuFields } from "@/components/saju/SajuForm";
import { Stepper } from "@/components/tarot/Stepper";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { InAppNotice } from "@/components/ui/InAppNotice";
import f from "@/app/(ko)/tarot/flow.module.css";
import n from "@/app/(ko)/tarot/new/situation/SituationPicker.module.css";
import { useAccount } from "@/lib/account/client";
import { SITE, won } from "@/lib/config";
import { isInAppBrowser, isKakaoTalk, isMetaInApp } from "@/lib/inApp";
import { PREMIUM, premiumPath } from "@/lib/premium/products";
import { SET_START_PARAM } from "@/lib/premium/setStart";
import { usePremiumStatus } from "@/lib/premium/status";
import type { SajuContext } from "@/lib/reading/types";
import { LOVE_STATUS_OPTIONS, WORK_STATUS_OPTIONS, saveSajuContext, saveSajuProfile, useSajuContext, useSajuProfile } from "@/lib/sajuFlow";
import { useFreshForm } from "@/lib/useFreshForm";

const PREVIEW_PATH = "/premium/newyear-2027/preview";
const noSubscribe = () => () => {};
/** An app's own browser other than KakaoTalk's and the three that get InAppNotice (Threads, Instagram, Facebook). */
const otherApp = () => isInAppBrowser(navigator.userAgent) && !isKakaoTalk(navigator.userAgent) && !isMetaInApp(navigator.userAgent);
const fromSetLink = () => new URLSearchParams(window.location.search).get(SET_START_PARAM) === "1";

/**
 * 2027 신년운세's step 1 (Task 21): the saved saju profile as one line (고치기) with the optional status chips,
 * or the birth form when there is none (or 고치기 was pressed). No concern box (saju-topics §18-1). The gold
 * 2027년 미리 보기 keeps the profile and the chips on this device, as the saju flow does, and opens the
 * preview; no birth data ever enters a URL. Under the title: from a set link (`?set=1`), while the set is sold, when it can be
 * bought; and to a known visitor in an app's own browser other than KakaoTalk's, that the Kakao login works right here
 * (another browser does not have what was entered here). In Threads, Instagram and Facebook that line gives way to
 * InAppNotice at the top of the screen (실행안 D1), so the two never say it twice.
 */
export function NewYearForm() {
  const router = useRouter();
  const { profile: savedProfile } = useSajuProfile();
  const saved = useSajuContext();
  // `?fresh=1` (가족·친구 것도 보기): the birth form from empty fields, no chips; what is saved stays as it is.
  const fresh = useFreshForm();
  const profile = fresh ? null : savedProfile;
  const account = useAccount();
  const status = usePremiumStatus();
  const inApp = useSyncExternalStore(noSubscribe, otherApp, () => false);
  const fromSet = useSyncExternalStore(noSubscribe, fromSetLink, () => false);
  const [editing, setEditing] = useState(false);
  const [context, setContext] = useState<SajuContext | null>(null);
  useEffect(() => {
    if (saved !== undefined && fresh !== undefined && context === null) setContext(fresh ? {} : saved);
  }, [saved, fresh, context]);

  const stepper = (
    <>
      {/* the saved birth stays in this app's browser */}
      <InAppNotice note={profile ? "다른 브라우저에서는 생일을 다시 넣어야 해요." : undefined} />
      <Stepper step={1} total={2} label={PREMIUM["newyear-2027"].name} backHref={premiumPath("newyear-2027")} backLabel={`${PREMIUM["newyear-2027"].name} 소개로 돌아가기`} />
    </>
  );
  const notes = (
    <>
      {fromSet && status?.set?.open ? <p className={p.hint}>{`신년운세 미리보기를 본 뒤 세트 ${won(SITE.price.set.krw)}으로 결제할 수 있어요`}</p> : null}
      {inApp && account && !account.user ? (
        <p className={p.hint}>앱 안에서는 카카오로 로그인해 주세요. 안 되면 Safari·Chrome에서 열고 생일을 다시 넣어 주세요.</p>
      ) : null}
    </>
  );
  if (profile === undefined || context === null) return <div className={f.screen}>{stepper}</div>;

  if (!profile || editing) {
    return (
      <div className={f.screen}>
        {stepper}
        <div className={f.intro}>
          <h1 className={f.title}>태어난 날을 알려 주세요</h1>
          {notes}
        </div>
        <div className={p.form}>
          <SajuFields
            initial={profile}
            initialContext={context}
            submitLabel="2027년 미리 보기"
            onDone={(form, chips) => {
              saveSajuProfile(form);
              saveSajuContext(chips);
              router.push(PREVIEW_PATH);
            }}
          />
        </div>
      </div>
    );
  }

  const toggle = (key: "loveStatus" | "workStatus", value: string) =>
    setContext((prev) => ({ ...prev, [key]: prev?.[key] === value ? undefined : value }) as SajuContext);

  return (
    <div className={f.screen}>
      {stepper}
      <div className={f.intro}>
        <h1 className={f.title}>2027년을 미리 볼게요</h1>
        {notes}
      </div>
      <WhoRows rows={[{ name: "나", form: profile, edit: "나의 태어난 날 고치기", onEdit: () => setEditing(true) }]} />

      <section className={f.group} aria-labelledby="ny-love">
        <h2 id="ny-love" className={f.groupLabel}>
          연애 <span className={n.optional}>(선택)</span>
        </h2>
        <div className={f.chips}>
          {LOVE_STATUS_OPTIONS.map((option) => (
            <Chip key={option.value} selected={context.loveStatus === option.value} onClick={() => toggle("loveStatus", option.value)}>
              {option.label}
            </Chip>
          ))}
        </div>
      </section>
      <section className={f.group} aria-labelledby="ny-work">
        <h2 id="ny-work" className={f.groupLabel}>
          일 <span className={n.optional}>(선택)</span>
        </h2>
        <div className={f.chips}>
          {WORK_STATUS_OPTIONS.map((option) => (
            <Chip key={option.value} selected={context.workStatus === option.value} onClick={() => toggle("workStatus", option.value)}>
              {option.label}
            </Chip>
          ))}
        </div>
        <p className={p.hint}>고르면 지금 상황에 맞춰 조금 더 구체적으로 풀어요</p>
      </section>

      <div className={f.footer}>
        <Button
          block
          onClick={() => {
            saveSajuContext(context);
            router.push(PREVIEW_PATH);
          }}
          trailing="→"
        >
          2027년 미리 보기
        </Button>
        <p className={p.hint}>누르면 출생 정보와 고른 상황을 풀이에 쓰려고 서버로 보내요.</p>
      </div>
    </div>
  );
}
