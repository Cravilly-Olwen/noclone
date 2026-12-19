import { expect, test } from "@playwright/test";

// Démonstrateur de billet quantique (T18).
// La partie complète tourne sur ordinateur et dans WebKit avec l'émulation d'un iPhone.
// Les cartes qui ne sont pas au centre sont cachées aux lecteurs d'écran, getByRole ne voit donc que l'étape en cours.

test("une partie complète puis une nouvelle partie @iphone", async ({
  page,
}) => {
  // On relève toute erreur de la page pendant la partie
  const erreurs: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") erreurs.push(message.text());
  });
  page.on("pageerror", (erreur) => erreurs.push(erreur.message));

  await page.goto("/billet-quantique");
  const demo = page.locator("#demo");

  // Étape 1, la banque émet un billet et dit d'où vient le hasard
  const emettre = demo.getByRole("button", { name: "Émettre un billet" });
  await emettre.click();
  await expect(demo.getByRole("button", { name: "Billet émis" })).toBeVisible();
  const source = demo.getByText(
    /^(Hasard quantique de l’ANU|Générateur de secours)$/,
  );
  await expect(source).toBeVisible();
  console.log(`Source du hasard ${await source.textContent()}`);

  // Étape 2, le faussaire copie le billet
  await demo.getByRole("button", { name: "Copier le billet" }).click();
  await expect(
    demo.getByRole("button", { name: "Billet copié" }),
  ).toBeVisible();

  // Étape 3, la banque vérifie et rend son verdict
  await demo.getByRole("button", { name: "Faire vérifier" }).click();
  const verdict = demo.getByText(/^(Faux démasqué\.|Le faux est passé\.)$/);
  await expect(verdict).toBeVisible();
  console.log(`Verdict ${await verdict.textContent()}`);

  // On rejoue, et la démonstration repart de la première étape
  await demo.getByRole("button", { name: "Rejouer" }).click();
  await expect(
    demo.getByRole("button", { name: "Émettre un billet" }),
  ).toBeEnabled();
  await expect(demo.getByRole("heading", { name: /Étape 1/ })).toBeVisible();
  await expect(verdict).toHaveCount(0);
  await expect(source).toHaveCount(0);

  expect(erreurs, "erreurs de la console").toEqual([]);
});

test("l'API du hasard renvoie 16 octets sans jamais montrer la clé", async ({
  request,
}) => {
  const reponse = await request.get("/api/qrng?nombre=16");
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()["cache-control"]).toContain("no-store");

  const texte = await reponse.text();
  const tirage = JSON.parse(texte) as { octets: number[]; source: string };
  console.log(`Source de l'API ${tirage.source}`);
  expect(Object.keys(tirage).sort()).toEqual(["octets", "source"]);
  expect(tirage.octets).toHaveLength(16);
  for (const octet of tirage.octets) {
    expect(Number.isInteger(octet) && octet >= 0 && octet <= 255).toBe(true);
  }
  expect(["anu", "secours"]).toContain(tirage.source);

  // On vérifie aussi la vraie clé quand elle est connue de la machine de test
  expect(texte).not.toMatch(/api[-_]?key|ANU_QRNG/i);
  const cle = process.env.ANU_QRNG_API_KEY;
  if (cle) expect(texte).not.toContain(cle);
});

for (const nombre of ["0", "65", "abc"]) {
  test(`l'API du hasard refuse nombre=${nombre}`, async ({ request }) => {
    const reponse = await request.get(`/api/qrng?nombre=${nombre}`);
    expect(reponse.status()).toBe(400);
  });
}
