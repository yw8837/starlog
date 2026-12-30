import { ToolGuide } from "@/components/seo/ToolGuide";
import { CARD_PATH } from "@/lib/cardPath";
import { SITE, won } from "@/lib/config";
import { NEW_TAROT_HREF } from "@/lib/freshStart";
import { guideHref } from "@/lib/hosts";
import { PREMIUM } from "@/lib/premium/products";

const guide = (slug: string) => guideHref(`/guide/${slug}`);

/** /my-cards: how a reading with one's own deck goes, which decks the camera knows, and what happens to the picture. */
export function MyCardsGuide() {
  const deep = PREMIUM["tarot-deep"];
  return (
    <ToolGuide
      id="my-cards-guide"
      title="내 카드로 풀이 보는 순서"
      intro={["손으로 섞고 뽑는 맛은 그대로 두고, 카드가 무엇을 말하는지 읽는 일만 도와 드려요."]}
      steps={{
        title: "이렇게 해요",
        items: [
          "무엇이 궁금한지, 지금 어떤 상황인지 골라요.",
          "질문을 떠올리며 내 덱을 섞고 3장(켈틱 크로스는 10장)을 뽑아요.",
          "자리마다 카드를 비춰요. 이름이 맞는지 보고 놓으면 다음 자리로 넘어가요.",
          "다 놓으면 그 카드로 내 질문의 풀이가 시작돼요.",
        ],
      }}
      parts={[
        {
          title: "어떤 덱을 알아보나요",
          list: true,
          items: [
            "라이더 웨이트 그림을 쓰는 덱이면 카메라가 알아봐요. 내 덱의 바보 카드가 위 그림과 같은 모습이면 돼요. 색을 다시 입힌 판도 그림의 구도가 같으면 대체로 알아봐요.",
            "그림이 전혀 다른 덱은 이름으로 골라 주세요. 78장 구성이 같으면 풀이는 똑같이 볼 수 있어요.",
            "그때도 그림 설명은 1909년 원판을 기준으로 해요. 내 덱의 그림과 다를 수 있어요.",
          ],
        },
        {
          title: "잘 비추는 요령",
          list: true,
          items: [
            "카드 한 장만 화면에 크게 담아요. 네 모서리가 다 보이면 가장 잘 읽혀요.",
            "코팅된 카드는 조명이 번들거리지 않게 살짝 기울여요.",
            "거꾸로 나온 카드는 거꾸로 둔 채 비춰요. 역방향으로 읽어요.",
          ],
        },
      ]}
      links={{
        title: "함께 보면 좋은 곳",
        items: [
          { href: NEW_TAROT_HREF, label: "화면에서 카드 3장 뽑기" },
          { href: CARD_PATH, label: "스타로그 카드 번호로 뜻 보기" },
          { href: guide("how-to-read-tarot"), label: "타로 카드 읽는 법" },
          { href: guide("upright-and-reversed"), label: "정방향과 역방향" },
          { href: guide("major-arcana-overview"), label: "메이저 아르카나 22장" },
        ],
      }}
      faq={{
        title: "자주 묻는 질문",
        items: [
          { q: "카메라 화면이나 사진이 저장되나요?", a: "아니요. 카드를 알아보는 일은 내 휴대폰 안에서만 해요. 화면과 사진은 어디에도 보내지 않아요. 풀이를 볼 때는 카드 이름과 자리, 방향, 고른 질문과 상황, 적은 메모, 이 기기에 남은 지난 풀이 요약(최대 3개)이 서버로 가요." },
          { q: "카드를 잘못 알아보면요?", a: "이름을 보여 드리고 맞는지 먼저 여쭤봐요. 다르면 '다른 카드예요'를 눌러 고르면 돼요. 방향도 직접 바꿀 수 있어요. 확실하지 않으면 비슷한 카드를 보여 드리고 여쭤봐요." },
          {
            q: "풀이는 얼마예요?",
            a: `화면에서 뽑는 타로와 같아요. 카드를 비춰 이름과 뜻을 보는 건 무료이고, 내 질문에 맞춘 맛보기는 로그인하면 볼 수 있어요. 전체 풀이는 카드 3장 ${won(SITE.price.tarotStandardKrw)}, ${deep.name} ${won(deep.krw)}이에요.`,
          },
          { q: "카메라가 안 열려요", a: "스레드나 인스타그램 안에서 연 화면이면 카메라가 막힐 수 있어요. 크롬이나 사파리로 다시 열거나, 사진으로 넣거나, 카드 이름을 직접 골라 주세요." },
        ],
      }}
    />
  );
}
