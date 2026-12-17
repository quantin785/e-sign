import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  QrDisplay,
  SeanceLive,
  SeanceLiveEvent,
} from "../../../api/seanceLive";
import { FakeTransmit } from "../../../hooks/fakeTransmit";
import {
  ALICE_ID,
  BRUNO_ID,
  CHLOE_ID,
  makeLiveState,
} from "../../../hooks/liveStateFixture";
import {
  getRequests,
  getRequestsTo,
  json,
  mockFetch,
  pendingReply,
  setXsrfCookie,
  trainerUser,
  type Reply,
} from "../../../test/fixtures";
import { renderApp } from "../../../test/renderApp";

// Le vrai client Transmit ouvre un flux réseau : on le remplace par un faux client.
vi.mock("@adonisjs/transmit-client", async () => {
  const { FakeTransmit: Fake } = await import("../../../hooks/fakeTransmit");
  return { Transmit: Fake };
});

// L'image du QR est simulée : la donnée renvoyée permet de retrouver l'URL encodée.
const toDataUrlMock = vi.hoisted(() => vi.fn());
vi.mock("qrcode", () => ({
  default: { toDataURL: toDataUrlMock },
  toDataURL: toDataUrlMock,
}));

const PAGE_URL = "/formateur/seances/1/suivi";
const GET_LIVE = "GET /api/seances/1/live";
const POST_QR = "POST /api/seances/1/qr";
const GET_QR = "GET /api/seances/1/qr/current";
const ME_ROUTE = "GET /api/me";
const CHANNEL = "seances/1";
const ACCESS_DENIED_MESSAGE = "Vous n'avez pas accès au suivi de cette séance.";
const QR_ROTATION_SECONDS = 30;
const NAMES_PATTERN = /Alice|Bruno|Chloé|David/;

function makeQr(): QrDisplay {
  return {
    seanceId: 1,
    code: "abc",
    scanPath: "/scan?seance=1&code=abc",
    rotationSeconds: QR_ROTATION_SECONDS,
    secondsRemaining: QR_ROTATION_SECONDS,
    expiresAt: "2026-12-17T11:30:00.000Z",
  };
}

/** Fait avancer l'horloge simulée et laisse React traiter les réponses reçues. */
async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

function lastTransmit() {
  const transmit = FakeTransmit.instances[FakeTransmit.instances.length - 1];
  if (!transmit)
    throw new Error(
      "Aucun client Transmit créé : le suivi n'ouvre pas de flux.",
    );
  return transmit;
}

/** Le serveur confirme l'abonnement : la page charge l'état complet. */
async function confirmSubscription() {
  await act(async () => {
    lastTransmit().options.onSubscription?.(CHANNEL);
    await vi.advanceTimersByTimeAsync(0);
  });
  await advance(0);
}

/** Événement reçu en direct du serveur. */
async function sendEvent(event: SeanceLiveEvent) {
  await act(async () => {
    lastTransmit().emit(CHANNEL, event);
  });
}

/** Affiche la page avec le formateur connecté ; l'abonnement est confirmé sauf demande contraire. */
async function openPage(
  live: SeanceLive | Reply | Reply[] = makeLiveState(),
  {
    isSubscriptionConfirmed = true,
    extraRoutes = {},
  }: {
    isSubscriptionConfirmed?: boolean;
    extraRoutes?: Record<string, Reply | Reply[]>;
  } = {},
) {
  setXsrfCookie("tok");
  const liveReplies =
    typeof live === "function" || Array.isArray(live) ? live : json(200, live);
  const fetchMock = mockFetch({
    [ME_ROUTE]: json(200, { user: trainerUser }),
    [GET_LIVE]: liveReplies,
    [POST_QR]: json(200, makeQr()),
    [GET_QR]: json(200, makeQr()),
    ...extraRoutes,
  });
  renderApp(PAGE_URL);
  await advance(0);
  await advance(0);
  if (isSubscriptionConfirmed) await confirmSubscription();
  return fetchMock;
}

/** Ligne du tableau d'un apprenant, retrouvée par son prénom. */
function rowOf(firstName: string) {
  return screen.getByRole("row", { name: new RegExp(firstName) });
}

/** Barre de progression des signatures (l'autre barre est le compte à rebours du QR). */
function signatureProgressBar() {
  const bars = screen.getAllByRole("progressbar");
  const bar = bars.find(
    (candidate) =>
      candidate.getAttribute("aria-valuemax") !== String(QR_ROTATION_SECONDS),
  );
  if (!bar) throw new Error("Barre des signatures introuvable");
  return bar;
}

/** Le message est affiché, sans tableau ni nom d'apprenant. */
function expectNoList(message: string) {
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.queryByText(NAMES_PATTERN)).not.toBeInTheDocument();
}

describe("SeanceLivePage", () => {
  beforeEach(() => {
    FakeTransmit.reset();
    vi.useFakeTimers();
    toDataUrlMock.mockImplementation(
      async (url: string) => `data:image/png;base64,${encodeURIComponent(url)}`,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    toDataUrlMock.mockReset();
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
  });

  it("T45 — la page reprend la maquette 2.3 : en-tête, pastille, ligne « date · horaire · salle » et carte QR", async () => {
    await openPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "Développement web" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Étape 2 sur 2 · appel validé à 10:02"),
    ).toBeInTheDocument();
    expect(screen.getByText(/jeudi 17 décembre 2026/)).toHaveTextContent(
      "jeudi 17 décembre 2026 · 10:00 – 11:30 · B204",
    );
    expect(
      screen.getByRole("heading", { level: 2, name: /QR/ }),
    ).toBeInTheDocument();
    expect(screen.getByAltText("QR code de la séance")).toBeInTheDocument();
    expect(toDataUrlMock.mock.calls.map(([url]) => url)).toContain(
      `${window.location.origin}/scan?seance=1&code=abc`,
    );
    expect(screen.getByText(/Nouveau code dans 30 s/)).toBeInTheDocument();
    expect(screen.getByText(/Valide jusqu.à 12:30/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Déconnexion" }),
    ).toBeInTheDocument();
  });

  it("T46 — écarts assumés avec la maquette : bandeau réécrit, pas de distance, pas de « Prolonger », pas de « Clôturer », lien « Corriger l'appel »", async () => {
    await openPage();

    expect(
      screen.getByText(
        "Un apprenant marqué absent qui scanne le QR est refusé et signalé ici. S'il est bien en salle, corrigez l'appel.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/m de la salle/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Prolonger/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Clôturer la séance/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Corriger l.appel/ }),
    ).toHaveAttribute("href", "/formateur/seances/1/appel");
  });

  it("T47 — compteur « X / Y présents ont signé » et barre proportionnelle", async () => {
    await openPage();
    const progressBar = signatureProgressBar();

    expect(screen.getByText(/1 \/ 2 présents ont signé/)).toBeInTheDocument();
    expect(progressBar).toHaveAttribute("aria-valuenow", "1");
    expect(progressBar).toHaveAttribute("aria-valuemax", "2");
  });

  it("T47 — variante : aucun Présent ni Retard donne « 0 / 0 » et une barre à 0 sans erreur", async () => {
    const live = makeLiveState();
    live.students = live.students.filter(
      (student) => student.status === "ABSENT" || student.status === "EXCUSED",
    );

    await openPage(live);

    expect(screen.getByText(/0 \/ 0 présents ont signé/)).toBeInTheDocument();
    expect(signatureProgressBar()).toHaveAttribute("aria-valuenow", "0");
  });

  it("T48 — le tableau liste Apprenant / Appel / Signature, avec le bon badge par ligne", async () => {
    await openPage();

    const headers = screen
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    const [, alice, bruno, chloe, david] = screen.getAllByRole("row");
    expect(headers).toEqual(["Apprenant", "Appel", "Signature"]);
    expect(alice).toHaveTextContent(/Alice/);
    expect(alice).toHaveTextContent("Présent");
    expect(alice).toHaveTextContent("Signé à 10:05");
    expect(bruno).toHaveTextContent(/Bruno/);
    expect(bruno).toHaveTextContent("Retard");
    expect(bruno).toHaveTextContent("En attente");
    expect(chloe).toHaveTextContent(/Chloé/);
    expect(chloe).toHaveTextContent("Absent");
    expect(chloe).toHaveTextContent("Non concerné");
    expect(david).toHaveTextContent(/David/);
    expect(david).toHaveTextContent("Excusé");
    expect(david).toHaveTextContent("Non concerné");
    expect(alice.querySelector(".student-avatar")).toHaveTextContent("AA");
  });

  it("T49 — R4 formateur : un événement SIGNED met à jour la ligne et le compteur sans recharger", async () => {
    const fetchMock = await openPage();

    await sendEvent({
      type: "SIGNED",
      studentId: BRUNO_ID,
      signedAt: "2026-12-17T09:12:00.000Z",
      method: "QR",
    });

    expect(rowOf("Bruno")).toHaveTextContent("Signé à 10:12");
    expect(screen.getByText(/2 \/ 2 présents ont signé/)).toBeInTheDocument();
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(1);
  });

  it("T50 — R4 formateur : un SCAN_REFUSED pour un inscrit affiche « Scan refusé à HH:MM », et une signature ultérieure remplace ce badge", async () => {
    const afterCorrection = makeLiveState();
    afterCorrection.students[2] = {
      ...afterCorrection.students[2],
      status: "PRESENT",
    };
    await openPage([json(200, makeLiveState()), json(200, afterCorrection)]);

    await sendEvent({
      type: "SCAN_REFUSED",
      studentId: CHLOE_ID,
      reason: "NOT_MARKED_PRESENT",
      refusedAt: "2026-12-17T09:16:00.000Z",
    });

    expect(rowOf("Chloé")).toHaveTextContent("Scan refusé à 10:16");
    expect(screen.getByText(/1 \/ 2 présents ont signé/)).toBeInTheDocument();

    await confirmSubscription();
    await sendEvent({
      type: "SIGNED",
      studentId: CHLOE_ID,
      signedAt: "2026-12-17T09:20:00.000Z",
      method: "QR",
    });

    expect(rowOf("Chloé")).toHaveTextContent("Signé à 10:20");
    expect(screen.queryByText(/Scan refusé/)).not.toBeInTheDocument();
  });

  it("T51 — un refus NOT_ENROLLED affiche une alerte sans nom au-dessus du tableau", async () => {
    await openPage();
    const rowsBefore = screen.getAllByRole("row").map((row) => row.textContent);

    await sendEvent({
      type: "SCAN_REFUSED",
      studentId: 999,
      reason: "NOT_ENROLLED",
      refusedAt: "2026-12-17T09:16:00.000Z",
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Scan refusé à 10:16 : un apprenant non inscrit dans cette classe a tenté de signer.",
    );
    expect(
      within(screen.getByRole("alert")).queryByText(NAMES_PATTERN),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("row").map((row) => row.textContent)).toEqual(
      rowsBefore,
    );
  });

  it("T52 — abonnement refusé (400) : message dédié, aucune liste", async () => {
    await openPage(makeLiveState(), { isSubscriptionConfirmed: false });

    await act(async () => {
      lastTransmit().options.onSubscribeFailed?.(
        new Response(null, { status: 400 }),
      );
    });

    expectNoList(ACCESS_DENIED_MESSAGE);
  });

  it("T52 — GET /live en 403 : le message de l'API, aucune liste", async () => {
    await openPage(json(403, { message: "Accès refusé." }));

    expectNoList("Accès refusé.");
  });

  it("T53 — connexion perdue : bandeau de reconnexion, puis « Connexion perdue. » avec « Réessayer » qui recrée la connexion", async () => {
    const fetchMock = await openPage();

    await act(async () => lastTransmit().options.onReconnectAttempt?.(1));
    const reconnecting = screen.getByText(
      "Connexion perdue : reconnexion en cours…",
    );
    await act(async () => lastTransmit().options.onReconnectFailed?.());
    const lost = screen.getByText(/Connexion perdue\./);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await advance(0);
    await confirmSubscription();

    expect(reconnecting).toBeInTheDocument();
    expect(lost).toBeInTheDocument();
    expect(FakeTransmit.instances).toHaveLength(2);
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(2);
    expect(screen.queryByText(/Connexion perdue/)).not.toBeInTheDocument();
  });

  it("T53b — liste pas encore chargée et flux perdu : « Connexion perdue. » et « Réessayer » sont affichés à la place du seul chargement", async () => {
    await openPage(pendingReply().reply, { isSubscriptionConfirmed: false });

    await act(async () => lastTransmit().options.onReconnectFailed?.());

    expect(screen.getByText(/Connexion perdue\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("T54 — « Plein écran » met seulement la carte QR en plein écran, et sans l'API Fullscreen le bouton n'est pas proposé", async () => {
    const requestFullscreen = vi.fn();
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    await openPage();

    fireEvent.click(screen.getByRole("button", { name: /Plein écran/ }));

    const fullscreenElement = requestFullscreen.mock.contexts[0] as HTMLElement;
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(
      within(fullscreenElement).getByRole("heading", { level: 2, name: /QR/ }),
    ).toBeInTheDocument();
    expect(
      within(fullscreenElement).queryByRole("table"),
    ).not.toBeInTheDocument();
    expect(
      within(fullscreenElement).queryByText(NAMES_PATTERN),
    ).not.toBeInTheDocument();
  });

  it("T54 — variante : sans l'API Fullscreen, le bouton « Plein écran » n'est pas proposé", async () => {
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
    Reflect.deleteProperty(document.documentElement, "requestFullscreen");

    await openPage();

    expect(screen.getByAltText("QR code de la séance")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Plein écran/ }),
    ).not.toBeInTheDocument();
  });

  describe("vignette de signature", () => {
    const SIGNATURE_IMAGE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
    const GET_ALICE_SIGNATURE = `GET /api/seances/1/signatures/${ALICE_ID}`;
    const GET_BRUNO_SIGNATURE = `GET /api/seances/1/signatures/${BRUNO_ID}`;

    it("T64 — une ligne signée au chargement affiche la vignette de la signature", async () => {
      await openPage(makeLiveState(), {
        extraRoutes: {
          [GET_ALICE_SIGNATURE]: json(200, { signature: SIGNATURE_IMAGE }),
        },
      });

      const thumbnail = within(rowOf("Alice")).getByAltText(
        "Signature de Alice Adam",
      );
      expect(thumbnail).toHaveAttribute("src", SIGNATURE_IMAGE);
      expect(rowOf("Alice")).toHaveTextContent("Signé à 10:05");
    });

    it("T65 — la vignette est chargée quand un événement SIGNED arrive", async () => {
      await openPage(makeLiveState(), {
        extraRoutes: {
          [GET_BRUNO_SIGNATURE]: json(200, { signature: SIGNATURE_IMAGE }),
        },
      });
      expect(within(rowOf("Bruno")).queryByRole("img")).not.toBeInTheDocument();

      await sendEvent({
        type: "SIGNED",
        studentId: BRUNO_ID,
        signedAt: "2026-12-17T09:12:00.000Z",
        method: "QR",
      });
      await advance(0);

      expect(
        within(rowOf("Bruno")).getByAltText("Signature de Bruno Bernard"),
      ).toHaveAttribute("src", SIGNATURE_IMAGE);
    });

    it("T66 — aucune requête de signature pour une ligne non signée, et le plein écran ne contient aucune vignette", async () => {
      const fetchMock = await openPage(makeLiveState(), {
        extraRoutes: {
          [GET_ALICE_SIGNATURE]: json(200, { signature: SIGNATURE_IMAGE }),
        },
      });
      const signatureRequests = getRequests(fetchMock).filter((request) =>
        request.url.includes("/signatures/"),
      );

      expect(signatureRequests.map((request) => request.url)).toEqual([
        `/api/seances/1/signatures/${ALICE_ID}`,
      ]);
      const qrCard = screen
        .getByRole("heading", { level: 2, name: /QR/ })
        .closest("article")!;
      expect(
        within(qrCard).queryByAltText(/Signature de/),
      ).not.toBeInTheDocument();
    });

    it("T67 — un échec de chargement laisse « Signé à HH:MM » affiché, sans vignette", async () => {
      await openPage(makeLiveState(), {
        extraRoutes: {
          [GET_ALICE_SIGNATURE]: json(404, {
            message: "Ressource introuvable.",
          }),
        },
      });

      expect(rowOf("Alice")).toHaveTextContent("Signé à 10:05");
      expect(within(rowOf("Alice")).queryByRole("img")).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { level: 1, name: "Développement web" }),
      ).toBeInTheDocument();
    });

    it("T68 — une image qui n'est pas un PNG en data URL n'est jamais affichée", async () => {
      await openPage(makeLiveState(), {
        extraRoutes: {
          [GET_ALICE_SIGNATURE]: json(200, {
            signature: "https://exemple.test/x.png",
          }),
        },
      });

      expect(within(rowOf("Alice")).queryByRole("img")).not.toBeInTheDocument();
    });
  });
});
