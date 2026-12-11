"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";

const axis = { stroke: "var(--text-3)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" }, labelStyle: { color: "var(--text-2)" }, cursor: { fill: "var(--surface-2)" } };

// Questões por dia: acertos x erros (barras empilhadas, 2 séries com legenda)
export function QuestoesPorDia({ data }: { data: { dia: string; acertos: number; questoes: number }[] }) {
  const d = data.map((x) => ({ dia: x.dia, Acertos: x.acertos, Erros: x.questoes - x.acertos }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={d} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="dia" {...axis} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axis} allowDecimals={false} />
          <Tooltip {...tip} />
          <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-2)" }} iconType="circle" />
          <Bar dataKey="Acertos" stackId="a" fill="var(--series-1)" stroke="var(--surface)" strokeWidth={1} />
          <Bar dataKey="Erros" stackId="a" fill="var(--series-2)" radius={[4, 4, 0, 0]} stroke="var(--surface)" strokeWidth={1} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Uma série: linha com pontos
export function LinhaSerie({ data, x, y, sufixo = "", dominio }: { data: Record<string, unknown>[]; x: string; y: string; sufixo?: string; dominio?: [number, number] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axis} domain={dominio} tickFormatter={(v) => `${v}${sufixo}`} />
          <Tooltip {...tip} formatter={(v) => [`${v}${sufixo}`, y]} />
          <Line type="monotone" dataKey={y} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3, strokeWidth: 2, stroke: "var(--surface)", fill: "var(--series-1)" }} connectNulls activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// Barras horizontais de uma série (ranking de artigos, incidência por banca…)
export function BarrasH({ data, label = "Questões", altura }: { data: { nome: string; valor: number }[]; label?: string; altura?: number }) {
  const h = altura ?? Math.max(120, data.length * 32 + 20);
  return (
    <div className="w-full" style={{ height: h }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" {...axis} allowDecimals={false} />
          <YAxis type="category" dataKey="nome" {...axis} width={150} tick={{ fill: "var(--text-2)", fontSize: 11 }} />
          <Tooltip {...tip} formatter={(v) => [v, label]} />
          <Bar dataKey="valor" fill="var(--series-1)" radius={[0, 4, 4, 0]} barSize={16} label={{ position: "right", fill: "var(--text-2)", fontSize: 11 }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarrasV({ data, label = "Questões" }: { data: { nome: string; valor: number }[]; label?: string }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 16, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="nome" {...axis} />
          <YAxis {...axis} allowDecimals={false} />
          <Tooltip {...tip} formatter={(v) => [v, label]} />
          <Bar dataKey="valor" fill="var(--series-1)" radius={[4, 4, 0, 0]} barSize={28} label={{ position: "top", fill: "var(--text-2)", fontSize: 11 }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
