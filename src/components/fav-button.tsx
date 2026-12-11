"use client";
import { useState } from "react";
import { toggleFavorito } from "@/app/actions/questoes";

export function FavButton({ tipo, refId, inicial }: { tipo: string; refId: string; inicial: boolean }) {
  const [on, setOn] = useState(inicial);
  return <button className="btn" onClick={async () => setOn(await toggleFavorito(tipo, refId))}>{on ? "★ Favorito" : "☆ Favoritar"}</button>;
}
