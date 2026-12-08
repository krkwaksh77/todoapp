# 할일 관리 앱

일일 할 일을 주간 계획·1년 목표와 연결해 관리하는 개인용 칸반 앱입니다. 요구사항은 [`docs/PRD.md`](docs/PRD.md)를 참고하세요.

- 할 일 CRUD, 칸반 보드(todo / doing / done) 드래그 앤 드롭
- 할 일 → 주간 계획 → 1년 목표 연결(N:1, 해제·변경 가능)
- 주간 진행률 = done ÷ 연결된 할 일 × 100 (연결 0개면 0%), 1년 목표 진행률 = 주간 진행률 평균
- 미연결 할 일 목록, 일일 / 주간 / 1년 기간 필터

## 기술 스택

Next.js 16 (App Router, Route Handlers) · React 19 · MongoDB + Mongoose · zod · TanStack Query · dnd-kit · Tailwind CSS 4 · Vitest · Playwright

## 실행

```bash
npm install

# MongoDB가 있다면
cp .env.example .env.local   # MONGODB_URI 수정
npm run dev                  # http://localhost:3000

# MongoDB 없이 바로 체험 (인메모리 DB, 종료 시 데이터 삭제)
npm run dev:memory
```

| 환경 변수 | 설명 |
|---|---|
| `MONGODB_URI` | MongoDB 연결 문자열 (예: `mongodb://127.0.0.1:27017/todoapp`, Atlas URI) |
| `GITHUB_CLIENT_ID` | GitHub OAuth App의 Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App의 Client secret (절대 커밋 금지, `.env.local`에만 기록) |
| `APP_URL` | 앱 접속 주소 (기본 `http://localhost:3000`), OAuth callback 호스트와 같아야 함 |

## 인증

GitHub 로그인이 필요합니다. 로그인한 사용자는 **자기 할 일·주간 계획·1년 목표만** 조회·수정·삭제할 수 있고, 다른 사용자의 데이터는 보이지 않습니다(없는 것처럼 `404`).

이 격리는 `src/lib/api.ts`의 `route()`(인증·요청 인프라)와 `src/lib/owner-scope.ts`의 owner-scope 플러그인(모든 모델 쿼리에 `user_id` 조건 자동 적용)이 처리합니다. 둘은 인프라이며 CRUD 로직이 아닙니다.

### GitHub OAuth 설정

1. GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**
2. Homepage URL: `http://localhost:3000`
3. Authorization callback URL: `http://localhost:3000/auth/github/callback`
4. 생성 후 **Client ID**를 복사하고 **Generate a new client secret**으로 Client secret을 만들어 `.env.local`에 넣습니다.
   ```
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   APP_URL=http://localhost:3000
   ```
5. 개발 서버를 재시작합니다(`.env.local`은 시작 시에만 읽힙니다).

OAuth App에는 callback 호스트를 **하나만** 등록할 수 있으므로 반드시 `http://localhost:3000`으로 접속하세요(다른 PC·휴대폰의 LAN 주소로는 로그인되지 않습니다).

### 기존 데이터 마이그레이션

인증 도입 전에 만든 할 일·주간 계획·1년 목표에는 소유자(`user_id`)가 없어, 마이그레이션 전에는 로그인해도 보이지 않습니다.

1. **먼저 DB를 백업하세요.**
2. 앱에 GitHub로 한 번 로그인해 User를 만듭니다.
3. 변경 없이 대상 개수만 확인(dry run):
   ```bash
   node scripts/migrate-assign-owner.mjs --github-login <내 GitHub 아이디>
   ```
4. 실제 적용 — 소유자 없는 문서에만 `user_id`를 지정하며, 다시 실행해도 0건만 바뀝니다:
   ```bash
   node scripts/migrate-assign-owner.mjs --github-login <내 GitHub 아이디> --apply
   ```
5. 되돌리기 — 이 마이그레이션이 지정한 문서의 `user_id`만 제거합니다:
   ```bash
   node scripts/migrate-assign-owner.mjs --github-login <내 GitHub 아이디> --revert
   ```

`.env.local`의 `MONGODB_URI`를 사용하며 대상 데이터베이스 이름만 출력합니다(URI는 출력하지 않음).

## 스크립트

| 명령 | 내용 |
|---|---|
| `npm run dev` / `npm run dev:memory` | 개발 서버 (`MONGODB_URI` 사용 / 인메모리 MongoDB) |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm run typecheck` | 라우트 타입 생성 후 `tsc --noEmit` |
| `npm test` | Vitest 단위·API 통합 테스트 (mongodb-memory-server) |
| `npm run migrate:owner -- --github-login <id> [--apply|--revert]` | 기존(소유자 없는) 데이터를 한 사용자에게 할당하는 마이그레이션 (기본은 dry run) |
| `npm run test:e2e` | Playwright E2E (인메모리 MongoDB + `next dev`를 자동 기동, 최초 1회 `npx playwright install chromium`) |

## API

모든 `/api/*` 엔드포인트는 로그인하지 않으면 `401`을 반환합니다. 모든 응답은 JSON입니다. 검증 실패·잘못된 id·존재하지 않는 대상으로의 연결은 `400`, 없는 리소스는 `404`입니다.

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/api/me` | 현재 로그인 사용자 `{ username, avatar_url }` |
| GET | `/auth/github` | GitHub 로그인 시작 (GitHub로 리다이렉트) |
| GET | `/auth/github/callback` | GitHub OAuth callback, 세션 쿠키 발급 |
| POST | `/auth/logout` | 로그아웃, 세션 삭제 |
| GET | `/api/todos?date=&from=&to=&weeklyPlanId=&unlinked=true&status=` | 할 일 조회 |
| POST | `/api/todos` | `{ title, date, weeklyPlanId? }` — 상태는 항상 `todo`로 생성 |
| GET / PATCH / DELETE | `/api/todos/:id` | PATCH: `{ title?, date?, status?, weeklyPlanId? }` (`null` = 연결 해제) |
| GET | `/api/weekly-plans?goalId=&year=` | 각 항목에 `progress: { done, total, percent }` |
| POST | `/api/weekly-plans` | `{ title, startDate, endDate, goalId? }` (`endDate ≥ startDate`) |
| GET / PATCH / DELETE | `/api/weekly-plans/:id` | GET은 연결된 `todos` 포함, DELETE 시 할 일은 남고 연결만 해제 |
| GET | `/api/goals?year=` | 각 항목에 `progress: { percent, weeklyPlanCount }` |
| POST | `/api/goals` | `{ title, year }` |
| GET / PATCH / DELETE | `/api/goals/:id` | GET은 연결된 `weeklyPlans`(진행률 포함) 포함, DELETE 시 주간 계획 연결만 해제 |

진행률은 DB에 저장하지 않고 조회할 때마다 계산하므로, 할 일 생성·상태 변경·수정·삭제·연결 변경이 항상 즉시 반영됩니다. 날짜는 시간대 문제를 피하기 위해 `YYYY-MM-DD` 문자열로 저장합니다.

## 구조

```
src/
  app/                 페이지(/, /todos, /weekly-plans[/id], /goals[/id])와 api/ Route Handlers
  components/          보드(kanban/), 폼, 목록, 공용 UI
  lib/                 db 연결, zod 검증, 진행률 계산·집계, API 헬퍼, 날짜 유틸
  lib/client/          fetch 클라이언트, TanStack Query 훅(낙관적 상태 변경)
  models/              Mongoose 모델 (Goal, WeeklyPlan, Todo, User, Session)
tests/                 Vitest
e2e/                   Playwright
scripts/dev-memory.mjs 인메모리 MongoDB + Next 실행기
scripts/migrate-assign-owner.mjs 기존 데이터 소유자 마이그레이션
```
