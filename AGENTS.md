# Next.js 화면을 만들 때 지킬 규칙

이 저장소에는 화면만 둡니다. API 서버는 다른 저장소에 있고 VM 에서 실행합니다.

## 일하는 순서
- 학생이 알려 준 API 명세와 확인 항목을 먼저 읽습니다. API 서버의 저장소는 읽기만 하고 고치지 않습니다. 명세에 없는 주소나 값이 필요하면 지어내지 않고 학생에게 묻습니다.
- 설계를 부탁받으면 방법마다 장단점을 보여 주고, 하나를 이유와 함께 추천합니다. 처음 나오는 용어는 한 줄로 설명합니다.
- 결정은 학생이 합니다. 학생이 정하면 구현 계획을 보여 주고, 승인받은 뒤 구현합니다.
- 구현하면 `npm run build` 를 실행해 결과를 보여 주고, 바꾼 파일과 이유를 알려 줍니다. 화면은 학생이 `npm run dev` 로 직접 확인합니다.
- 바뀐 파일의 목록을 보여 주고, 학생이 승인하면 commit 하고 push 합니다. 메시지는 한국어 한 문장으로 적습니다.

## 구현 프레임워크
- Next.js 의 App Router 와 TypeScript 를 씁니다. 코드를 쓰기 전에 `node_modules/next/dist/docs/` 에서 이 버전의 문서를 봅니다.
- 이미 설치된 패키지로 만듭니다. 새 패키지는 먼저 학생에게 묻습니다.
- 화면의 글은 한국어로 쓰고, 휴대전화 너비에서도 읽히게 합니다.
- 처음 구현할 때 `vercel.json` 도 만들어 배포 지역을 서울(`icn1`)로 적습니다.

## 하지 말 것
- 이 폴더의 `.env.local` 과 다른 폴더의 `.env` 에 든 값을 대화나 터미널에 출력하지 않습니다. 학생이 값을 옮겨 달라고 하면 파일에서 파일로 바로 옮기고, 환경 변수의 이름만 알려 줍니다.
- 키, 비밀번호, 서버의 IP 를 코드와 문서에 적지 않습니다.
- Vercel 에서는 학생이 부탁한 일만 합니다. 환경 변수는 학생이 Vercel 화면에서 직접 등록합니다. `.env.local` 은 commit 하지 않습니다.
- 요청하지 않은 화면과 기능을 더하지 않습니다.

## 코딩 원칙
1. 코딩 전에 생각하기: 가정을 말하고, 확실하지 않으면 추측하지 말고 묻습니다.
2. 단순함 먼저: 요청한 것만 가장 적은 코드로 만듭니다. 요청하지 않은 기능과 추상화, 일어날 수 없는 경우의 예외 처리를 넣지 않습니다.
3. 필요한 곳만 고치기: 요청과 관계없는 코드, 주석, 서식을 고치지 않습니다.
4. 목표로 확인하기: 할 일을 출력으로 확인할 수 있는 목표로 바꾸고, 확인될 때까지 고칩니다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
