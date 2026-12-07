"use client";

// Code QR du Check, affiché sur le téléphone du client pendant deux minutes.
//
// Pourquoi un code QR ?
// Le Check se fait en personne. L'ami scanne le code avec l'appareil photo de son téléphone,
// ce qui ouvre la page /amis/check avec le code dans l'adresse. Un pirate à distance
// ne peut pas voir ce code, et il expire après deux minutes.
//
// Paramètres
//   lien    adresse complète à ouvrir, avec le code Check
//   fin     heure de fin de validité, en millisecondes
//   onFin   appelée quand le code expire
//
// « use client », car l'image est générée dans le navigateur.

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Timer } from "@/components/ui/Timer";

type Props = {
  lien: string;
  fin: number;
  onFin: () => void;
};

export function QrCheck({ lien, fin, onFin }: Props) {
  const [image, setImage] = useState("");

  // Image du code QR, générée à partir du lien.
  useEffect(() => {
    QRCode.toDataURL(lien, { width: 280, margin: 2 }).then(setImage);
  }, [lien]);

  if (!image) return null;

  return (
    <div>
      {/* Le QR est une image générée, next/image n'apporte rien ici. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} width={280} height={280} alt="Code QR du Check" />
      <p>
        Expire dans <Timer end={fin} onEnd={onFin} />
      </p>
      <p>
        Pour tester sur un seul ordinateur, ouvrez ce lien dans un autre
        navigateur, avec un autre compte. <a href={lien}>{lien}</a>
      </p>
    </div>
  );
}
