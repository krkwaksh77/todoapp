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

인증이 없는 단일 사용자 앱입니다. 외부에 배포한다면 접근 보호(예: Vercel Deployment Protection)나 인증을 추가하세요.

## 스크립트

| 명령 | 내용 |
|---|---|
| `npm run dev` / `npm run dev:memory` | 개발 서버 (`MONGODB_URI` 사용 / 인메모리 MongoDB) |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm run typecheck` | 라우트 타입 생성 후 `tsc --noEmit` |
| `npm test` | Vitest 단위·API 통합 테스트 (mongodb-memory-server) |
| `npm run test:e2e` | Playwright E2E (인메모리 MongoDB + `next dev`를 자동 기동, 최초 1회 `npx playwright install chromium`) |

## API

모든 응답은 JSON입니다. 검증 실패·잘못된 id·존재하지 않는 대상으로의 연결은 `400`, 없는 리소스는 `404`입니다.

| 메서드 | 경로 | 설명 |
|---|---|---|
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
  models/              Mongoose 모델 (Goal, WeeklyPlan, Todo)
tests/                 Vitest
e2e/                   Playwright
scripts/dev-memory.mjs 인메모리 MongoDB + Next 실행기
```
