# mightyhander

클라이밍 크루 앱 샘플. https://zoomdot.github.io/mightyhander/

- 홈: 미확인 카드(참석·뒷풀이·암장 투표, 정산, 공지), 일정과 지난 기록, 월 보기
- 통계: 주·월·올해 운동 횟수, 자주 간 암장, 암장별 하루 평균 완등 색
- 크루: 공지, TOP 3, 성장 중인 멤버, 멤버 구성, 암장 난이도표 관리
- 게스트 링크: 로그인 없이 해당 일정만 표시

서버 없이 동작하는 샘플이라 입력한 내용은 보는 사람의 브라우저에만 저장됩니다. 크루, 암장, 기록은 예시 데이터입니다.

## 실행

```bash
python3 -m http.server 8140
```

## 사용한 오픈소스

- [Glass-HQ/liquid-glass](https://github.com/Glass-HQ/liquid-glass) (MIT)
- [Phosphor Icons](https://phosphoricons.com) (MIT)
- [Pretendard](https://github.com/orioncactus/pretendard) (OFL)

사진은 별도 허락 없이 사용할 수 없습니다.
