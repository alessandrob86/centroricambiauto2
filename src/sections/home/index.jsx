import React from "react";
import "./home.css";
import { Apertura } from "./Apertura.jsx";
import { Numeri } from "./Numeri.jsx";
import { Marchi } from "./Marchi.jsx";
import { Servizi } from "./Servizi.jsx";
import { Perche } from "./Perche.jsx";
import { FasciaL2F } from "./FasciaL2F.jsx";
import { Anniversario } from "./Anniversario.jsx";
import { Locations } from "../Locations.jsx";

export function Home({ onNavigate }) {
  return (
    <div className="hm">
      <Apertura onNavigate={onNavigate} />
      <Numeri />
      <Marchi />
      <Servizi />
      <Perche />
      <FasciaL2F />
      <Locations />
      <Anniversario onNavigate={onNavigate} />
    </div>
  );
}
