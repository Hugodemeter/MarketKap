import { LegalDoc } from "@/components/LegalDoc";
import { LEGAL, legalOr } from "@/lib/legal";

export const metadata = { title: "Confidentialité" };

export default function Confidentialite() {
  return (
    <LegalDoc title="Politique de confidentialité">
      <h2>Responsable du traitement</h2>
      <p>{legalOr(LEGAL.company)}, {legalOr(LEGAL.address)}. Contact : {legalOr(LEGAL.email)}.</p>
      <h2>Données collectées</h2>
      <p>Compte : nom, adresse e-mail, mot de passe (chiffré), téléphone s&apos;il est renseigné. Portefeuille : les opérations que tu saisis. Abonnement : statut et formule ; les données de carte sont traitées uniquement par notre prestataire de paiement (Whop ou Stripe) et ne sont jamais stockées par MarketKap. Messages publiés dans la Communauté. Abonnements aux notifications de l&apos;appareil.</p>
      <h2>Finalités et bases légales</h2>
      <p>Fournir le service et gérer l&apos;abonnement (exécution du contrat) ; envoyer les alertes que tu as activées (consentement, désactivable dans les paramètres) ; respecter nos obligations comptables (obligation légale).</p>
      <h2>Destinataires</h2>
      <p>Prestataires techniques : Vercel (hébergement), Neon (base de données), Whop et Stripe (paiement), et le service d&apos;envoi d&apos;e-mails lorsqu&apos;il est activé. Aucune donnée n&apos;est vendue.</p>
      <h2>Durée de conservation</h2>
      <p>Pendant la durée du compte, puis 3 ans après la dernière activité ; les pièces comptables 10 ans.</p>
      <h2>Tes droits</h2>
      <p>Accès, rectification, effacement, portabilité, opposition et limitation : écris à {legalOr(LEGAL.email)}. Tu peux aussi saisir la CNIL (cnil.fr).</p>
    </LegalDoc>
  );
}
