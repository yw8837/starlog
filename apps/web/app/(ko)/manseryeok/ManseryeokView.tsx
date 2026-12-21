"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ChartPanel } from "@/components/saju/ChartPanel";
import { HiddenStems } from "@/components/saju/HiddenStems";
import { InputLine } from "@/components/saju/InputLine";
import { SajuFields } from "@/components/saju/SajuForm";
import { chartFor, type ChartResult } from "@/components/saju/useSajuChart";
import { Button } from "@/components/ui/Button";
import { saveSajuContext, saveSajuProfile, useSajuProfile } from "@/lib/sajuFlow";
import type { SajuForm } from "@/lib/sajuForm";
import s from "./manseryeok.module.css";

const CONSENT = "출생 정보를 만세력 계산에 쓰는 데 동의해요";

/**
 * /manseryeok's tool: the birth fields, then the chart computed here in the browser. The birth stays in this component's state
 * (anyone's may be looked up); it becomes the device's saved one only when the visitor goes on to the reading.
 */
export function ManseryeokView() {
  const router = useRouter();
  const { profile } = useSajuProfile();
  const [shown, setShown] = useState<{ form: SajuForm; result: ChartResult } | null>(null);
  // After 다른 생일로 보기 the fields start empty, not from the saved birth.
  const [blank, setBlank] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // The pressed button leaves the page with its view: focus follows to the new one's top, so nobody loses their place.
  // optional call: a browser (or jsdom) without scrollIntoView just stays where it is
  const toTop = () =>
    requestAnimationFrame(() => {
      topRef.current?.focus({ preventScroll: true });
      topRef.current?.scrollIntoView?.({ block: "start" });
    });

  if (shown) {
    const { form, result } = shown;
    const same = JSON.stringify(profile) === JSON.stringify(form);
    const replaces = Boolean(profile) && !same;
    const goOn = () => {
      // The 요즘 상황 chips were picked for another birth (or are left over from an erased one): this reading starts without them.
      if (!same) saveSajuContext({});
      saveSajuProfile(form);
      router.push("/saju/chart");
    };
    const again = () => {
      setShown(null);
      setBlank(true);
      toTop();
    };
    return (
      <div key="result" className={s.view} ref={topRef} role="group" aria-label="만세력 결과" tabIndex={-1}>
        <InputLine form={form} />
        <ChartPanel result={result} />
        {"chart" in result ? <HiddenStems chart={result.chart} /> : null}
        <div className={s.actions}>
          <Button block trailing="→" onClick={goOn}>
            이 생일로 사주 풀이 보기
          </Button>
          <p className={s.note}>
            {replaces ? "누르면 이 기기에 저장된 생일이 이 생일로 바뀌어요." : "누르면 이 생일을 이 기기에 저장해요."} 로그인했다면 맛보기 풀이를 쓰려고 출생 정보를 서버로 보내요.
          </p>
          <Button variant="secondary" block onClick={again}>
            다른 생일로 보기
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div key="fields" className={s.view} ref={topRef} role="group" aria-label="생일 넣기" tabIndex={-1}>
      {/* Remounts once a saved birth is read, so the fields start from it; until then they take no pick. */}
      <SajuFields
        key={profile && !blank ? "saved" : "empty"}
        initial={profile && !blank ? profile : null}
        ready={profile !== undefined}
        chips={false}
        consentLabel={CONSENT}
        submitLabel="만세력 보기"
        onDone={(form) => {
          setShown({ form, result: chartFor(form) });
          toTop();
        }}
      />
      <p className={s.note}>생일은 이 화면에서만 계산해요. 저장하거나 서버로 보내지 않아요.</p>
    </div>
  );
}
