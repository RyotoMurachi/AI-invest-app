import React from "react";
import { TrendingUp, TrendingDown, DollarSign, Briefcase } from "lucide-react";
import { useT } from "../i18n";

interface Props {
  data: {
    cash_balance: number;
    total_value: number;
    total_gain: number;
    total_gain_pct: number;
    starting_balance: number;
  };
}

const fmt = (n: number, decimals = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export default function PortfolioSummary({ data }: Props) {
  const { t } = useT();
  const up = data.total_gain >= 0;

  const cards = [
    {
      label: t("totalValue"),
      value: `$${fmt(data.total_value)}`,
      icon: <Briefcase size={20} />,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: t("cashAvailable"),
      value: `$${fmt(data.cash_balance)}`,
      icon: <DollarSign size={20} />,
      color: "text-emerald-400",
      bg: "bg-emerald-400/10",
    },
    {
      label: t("totalPnl"),
      value: `${up ? "+" : ""}$${fmt(data.total_gain)}`,
      sub: `${up ? "+" : ""}${fmt(data.total_gain_pct)}%`,
      icon: up ? <TrendingUp size={20} /> : <TrendingDown size={20} />,
      color: up ? "text-green-400" : "text-red-400",
      bg: up ? "bg-green-400/10" : "bg-red-400/10",
    },
    {
      label: t("startingBalance"),
      value: `$${fmt(data.starting_balance)}`,
      icon: <DollarSign size={20} />,
      color: "text-slate-400",
      bg: "bg-slate-400/10",
    },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
      {cards.map((c) => (
        <div
          key={c.label}
          style={{
            background: "#1a1d2e",
            borderRadius: 12,
            padding: "20px 24px",
            border: "1px solid #2d3148",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 6 }}>{c.label}</p>
              <p className={c.color} style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.5px" }}>
                {c.value}
              </p>
              {c.sub && (
                <p className={c.color} style={{ fontSize: 13, marginTop: 3 }}>
                  {c.sub}
                </p>
              )}
            </div>
            <div
              className={`${c.bg} ${c.color}`}
              style={{ padding: 10, borderRadius: 8, marginTop: 4 }}
            >
              {c.icon}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
