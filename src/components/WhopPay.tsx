"use client";

import { useMemo, useState } from "react";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";

/** Formulaire de paiement Whop (carte, Apple Pay…) affiché dans la page, sans redirection vers whop.com. */
export function WhopPay({ ch, email, returnUrl, promo }: { ch: string; email?: string; returnUrl: string; promo?: string }) {
  const elements = useMemo(() => loadWhop(), []);
  const [err, setErr] = useState(false);
  if (err) return <p className="pay-err">Le formulaire de paiement n&apos;a pas pu se charger. Recharge la page.</p>;
  return (
    <WhopElements
      elements={elements}
      locale="fr"
      appearance={{ theme: { appearance: "light", accentColor: "blue" } }}
      onLoadError={() => setErr(true)}
    >
      <Checkout
        checkoutConfiguration={ch}
        promoCode={promo}
        returnUrl={returnUrl}
        onComplete={() => { window.location.href = returnUrl; }}
      >
        <CheckoutElement buyerEmail={email ?? ""} lockBuyerEmail={!!email} />
      </Checkout>
    </WhopElements>
  );
}
