"use client";

import { useState } from "react";
import { useTodos } from "@/lib/client/hooks";
import { today } from "@/lib/dates";
import { TodoForm } from "@/components/TodoForm";
import { TodoList } from "@/components/TodoRow";
import { Empty, ErrorText, PageHeader, Section, inputCls } from "@/components/ui";

export default function TodosPage() {
  const [date, setDate] = useState(today);
  const daily = useTodos({ date });
  const unlinked = useTodos({ unlinked: true });

  return (
    <>
      <PageHeader title="일일 할 일">
        <input aria-label="날짜 선택" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </PageHeader>
      <div className="space-y-6">
        <Section title="새 할 일">
          <TodoForm key={date} defaultDate={date} />
        </Section>
        <Section title={`${date} 할 일`}>
          <ErrorText error={daily.error} />
          {daily.data?.length ? <TodoList todos={daily.data} /> : <Empty>이 날짜의 할 일이 없습니다.</Empty>}
        </Section>
        <section aria-label="미연결 할 일">
          <Section
            title="주간 계획 미연결 할 일"
            aside={<span className="text-xs tabular-nums text-muted">{unlinked.data?.length ?? 0}개</span>}
          >
            <ErrorText error={unlinked.error} />
            {unlinked.data?.length ? <TodoList todos={unlinked.data} /> : <Empty>모든 할 일이 주간 계획에 연결되어 있습니다.</Empty>}
          </Section>
        </section>
      </div>
    </>
  );
}
