import { LegalDoc } from "@/components/LegalDoc";
import { LEGAL, legalOr } from "@/lib/legal";

export const metadata = { title: "Mentions légales" };

export default function MentionsLegales() {
  return (
    <LegalDoc title="Mentions légales">
      <h2>Éditeur</h2>
      <p>{legalOr(LEGAL.company)}<br />{legalOr(LEGAL.address)}<br />Immatriculation : {legalOr(LEGAL.registration)}<br />TVA : {legalOr(LEGAL.vat)}<br />Directeur de la publication : {legalOr(LEGAL.director)}<br />Contact : {legalOr(LEGAL.email)}</p>
      <h2>Hébergement</h2>
      <p>{LEGAL.host}</p>
      <h2>Nature du service</h2>
      <p>MarketKap est un outil d&apos;information et de pédagogie financière. Les contenus publiés (analyses, stock picks, portefeuille de Scale Investor, indicateurs) ne constituent ni un conseil en investissement personnalisé, ni une recommandation d&apos;achat ou de vente. Investir en Bourse comporte un risque de perte en capital. Les performances passées ne préjugent pas des performances futures.</p>
      <h2>Données de marché</h2>
      <p>Les cours et données financières proviennent de sources publiques (publications des sociétés, SEC, fournisseurs de données). Elles peuvent comporter des retards ou des erreurs et sont fournies sans garantie.</p>
    </LegalDoc>
  );
}
