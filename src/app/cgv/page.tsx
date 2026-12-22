import { LegalDoc } from "@/components/LegalDoc";
import { LEGAL, legalOr } from "@/lib/legal";
import { PREMIUM, VIP, WELCOME, euro, welcomePrice } from "@/lib/offers";

export const metadata = { title: "Conditions générales de vente" };

export default function Cgv() {
  return (
    <LegalDoc title="Conditions générales de vente">
      <h2>1. Vendeur</h2>
      <p>Le service MarketKap est vendu par {legalOr(LEGAL.company)}, {legalOr(LEGAL.address)}, immatriculation {legalOr(LEGAL.registration)}. Contact : {legalOr(LEGAL.email)}.</p>
      <h2>2. Service</h2>
      <p>MarketKap est une plateforme en ligne d&apos;information et de pédagogie financière. L&apos;offre Gratuite est accessible à toute personne inscrite. Les offres payantes donnent accès aux fonctionnalités décrites sur la page Offres au moment de la souscription. Aucun contenu ne constitue un conseil en investissement personnalisé.</p>
      <h2>3. Prix</h2>
      <p>Premium : {euro(PREMIUM.monthly)} par mois ou {euro(PREMIUM.yearly)} par an. VIP : {euro(VIP.monthly)} par mois ou {euro(VIP.yearly)} par an. Prix en euros toutes taxes comprises. Offre de bienvenue : les comptes créés depuis moins de {WELCOME.days} jours et jamais abonnés paient le premier mois de Premium mensuel {euro(welcomePrice(PREMIUM))}, puis {euro(PREMIUM.monthly)} par mois. Offre programme : les clients disposant d&apos;un code reçu dans le cadre de leur programme bénéficient de Premium mensuel offert pendant la durée affichée avant validation. Leur moyen de paiement est enregistré sans être débité ; sauf résiliation avant la fin de cette durée, l&apos;abonnement se poursuit à {euro(PREMIUM.monthly)} par mois à la date affichée lors de la souscription.</p>
      <h2>4. Paiement et renouvellement</h2>
      <p>Le paiement se fait par carte via notre prestataire de paiement (Whop ou Stripe), au début de chaque période. L&apos;abonnement se renouvelle automatiquement pour la même durée tant qu&apos;il n&apos;est pas résilié. En cas d&apos;échec de paiement, l&apos;accès payant peut être suspendu jusqu&apos;à régularisation.</p>
      <h2>5. Sans engagement, résiliation</h2>
      <p>L&apos;abonnement est résiliable à tout moment depuis Paramètres, rubrique Abonnement. La résiliation prend effet à la fin de la période en cours, déjà payée ; aucun remboursement au prorata n&apos;est dû. Le compte repasse ensuite en offre Gratuite.</p>
      <h2>6. Droit de rétractation</h2>
      <p>Le client consommateur dispose en principe de 14 jours pour se rétracter. Le service étant fourni immédiatement après le paiement, le client demande expressément, avant de payer, l&apos;exécution immédiate et reconnaît perdre son droit de rétractation (article L221-28 du Code de la consommation).</p>
      <h2>7. Responsabilité</h2>
      <p>Les données sont fournies à titre informatif, sans garantie d&apos;exactitude ou d&apos;exhaustivité. Les décisions d&apos;investissement relèvent de la seule responsabilité du client. Investir comporte un risque de perte en capital.</p>
      <h2>8. Réclamations et médiation</h2>
      <p>Toute réclamation est à adresser à {legalOr(LEGAL.email)}. En cas de litige non résolu, le client consommateur peut recourir gratuitement à un médiateur de la consommation : {legalOr(LEGAL.mediator)}.</p>
      <h2>9. Droit applicable</h2>
      <p>Les présentes conditions sont soumises au droit français, sans priver le consommateur de la protection des règles impératives de son pays de résidence.</p>
    </LegalDoc>
  );
}
