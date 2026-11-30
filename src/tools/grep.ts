import { createTool } from "@mastra/core/tools";
import { z } from "zod";

// Grep: Udir's national database of LK20 curricula, subjects and exams.
// Docs: https://github.com/Utdanningsdirektoratet/KL06-LK20-public/wiki
// Without GREP_API_KEY, calls are rate limited to ~100 per minute.


export const sokGrep = createTool({
  id: "sok_grep",
  description:
    "Søker etter koder i Udirs læreplandatabase (Grep) ut fra navn. Bruk først når du ikke kjenner koden: " +
    "'laereplan' gir læreplankoder (f.eks. ITK02-01), 'programomraade' gir programområder (f.eks. IMITK2---- for Vg2 IT), " +
    "'fagkode' gir fagkoder (f.eks. ITK2004). Returnerer bare gjeldende (publiserte) treff.",
  inputSchema: z.object({
    sok: z.string().min(2).describe("Navn eller del av navn, f.eks. 'informasjonsteknologi' eller 'driftsstøtte'"),
    type: z.enum(["laereplan", "programomraade", "fagkode"]),
  }),
  execute: async ({ sok, type }) => {
    const url =
      type === "laereplan"
        ? "https://data.udir.no/kl06/v201906/laereplaner-lk20"
        : type === "programomraade"
          ? "https://data.udir.no/kl06/v201906/programomraader"
          : "https://data.udir.no/kl06/v201906/fagkoder";
    const res = await fetch(url, {
      headers: { "User-Agent": "StudentChat/0.0.1", "x-api-key": process.env.GREP_API_KEY ?? "" },
    });
    if (!res.ok) throw new Error(`Grep svarte ${res.status} for ${url}.`);
    const list: any = await res.json();

    const q = sok.toLowerCase();
    const treff = list
      .filter((x: any) => String(x.status).endsWith("status_publisert"))
      .map((x: any) => ({ kode: x.kode, navn: x.tittel.find((t: any) => t.spraak === "default")?.verdi ?? "" }))
      .filter((x: any) => x.navn.toLowerCase().includes(q) || x.kode.toLowerCase().includes(q))
      .slice(0, 15);
    return { treff, antall: treff.length };
  },
});

export const fagIProgramomraade = createTool({
  id: "hent_fag_i_programomraade",
  description:
    "Henter alle fag (fagkoder) i et programområde, f.eks. IMITK2---- (Vg2 informasjonsteknologi) eller IMIKM1---- (Vg1 IM). " +
    "Bruk når eleven forteller hvilket programområde de går på, eller spør hvilke fag de har.",
  inputSchema: z.object({
    programomraadekode: z.string().describe("For eksempel IMITK2----"),
  }),
  execute: async ({ programomraadekode }) => {
    const headers = { "User-Agent": "StudentChat/0.0.1", "x-api-key": process.env.GREP_API_KEY ?? "" };
    const [omraadeRes, fagRes] = await Promise.all([
      fetch(`https://data.udir.no/kl06/v201906/programomraader/${programomraadekode}`, { headers }),
      fetch(`https://data.udir.no/kl06/v201906/programomraader/${programomraadekode}/fagkoder`, { headers }),
    ]);
    if (!omraadeRes.ok || !fagRes.ok) throw new Error(`Fant ikke programområdet ${programomraadekode} i Grep.`);
    const omraade: any = await omraadeRes.json();
    const fag: any = await fagRes.json();

    return {
      programomraade: omraade.tittel.find((t: any) => t.spraak === "default")?.verdi,
      fag: fag
        .filter((f: any) => String(f.status).endsWith("status_publisert"))
        .map((f: any) => ({ fagkode: f.kode, navn: f.tittel })),
    };
  },
});

export const laereplan = createTool({
  id: "hent_laereplan",
  description:
    "Henter en LK20-læreplan fra Grep: kjerneelementer og alle kompetansemål, gruppert i kompetansemålsett. " +
    "Bruk når eleven spør hva de skal kunne i et fag, hva en prøve eller eksamen dekker, eller vil ha øvingsoppgaver knyttet til målene. " +
    "Eksempler: ITK02-01 (Vg2 IT), IKM01-01 (Vg1 IM), INF01-03 (informasjonsteknologi).",
  inputSchema: z.object({
    laereplankode: z.string().describe("For eksempel ITK02-01"),
  }),
  execute: async ({ laereplankode }) => {
    const headers = { "User-Agent": "StudentChat/0.0.1", "x-api-key": process.env.GREP_API_KEY ?? "" };
    const planRes = await fetch(`https://data.udir.no/kl06/v201906/laereplaner-lk20/${laereplankode}`, { headers });
    if (!planRes.ok) throw new Error(`Fant ikke læreplanen ${laereplankode} i Grep.`);
    const plan: any = await planRes.json();

    const kjerneRefs = plan["om-faget-kapittel"]?.["kjerneelementer-i-faget"]?.kjerneelementer ?? [];
    const settRefs = plan["kompetansemaal-kapittel"]?.kompetansemaalsett ?? [];

    const kjerneelementer = await Promise.all(
      kjerneRefs.map(async (ref: any) => {
        const ke: any = await (await fetch(ref["url-data"], { headers })).json();
        return { navn: ke.tittel.tekst.find((t: any) => t.spraak === "default")?.verdi, beskrivelse: ke.beskrivelse.tekst.find((t: any) => t.spraak === "default")?.verdi };
      }),
    );

    const kompetansemaalsett = await Promise.all(
      settRefs.map(async (ref: any) => {
        const sett: any = await (await fetch(ref["url-data"], { headers })).json();
        return {
          kode: sett.kode,
          navn: sett.tittel.tekst.find((t: any) => t.spraak === "default")?.verdi,
          kompetansemaal: (sett.kompetansemaal ?? []).map((m: any) => ({ kode: m.kode, maal: m.tittel })),
        };
      }),
    );

    return {
      kode: plan.kode,
      navn: plan.tittel.tekst.find((t: any) => t.spraak === "default")?.verdi,
      kjerneelementer,
      kompetansemaalsett,
      kilde: `https://www.udir.no/lk20/${plan.kode}`,
    };
  },
});

export const eksamen = createTool({
  id: "hent_eksamensordning",
  description:
    "Henter eksamens- og vurderingsordningen for en fagkode fra Grep: eksamensform, om faget kan trekkes eller er obligatorisk, " +
    "karakteruttrykk, og om oppgave og sensur er lokal eller sentral. Bruk når eleven spør hvordan eksamen i et fag foregår. " +
    "Eksempel: ITK2004 (tverrfaglig eksamen Vg2 IT). Bruk sok_grep med type 'fagkode' hvis du ikke har koden.",
  inputSchema: z.object({
    fagkode: z.string().describe("For eksempel ITK2004"),
  }),
  execute: async ({ fagkode }) => {
    const res = await fetch(`https://data.udir.no/kl06/v201906/fagkoder/${fagkode}`, {
      headers: { "User-Agent": "StudentChat/0.0.1", "x-api-key": process.env.GREP_API_KEY ?? "" },
    });
    if (!res.ok) throw new Error(`Fant ikke fagkoden ${fagkode} i Grep.`);
    const fag: any = await res.json();

    const ordninger = (fag.vurderingsordning ?? []).map((o: any) => ({
      gjelder: String(o.elevtype).includes("privatist") ? "privatist" : "elev",
      eksamensordning: o["type-eksamensordning"]?.tittel,
      trekkordning: o.trekkordning?.tittel,
      karakteruttrykk: o.vurderingsuttrykk?.tittel,
      eksamensformPaaVitnemaal: o["eksamensform-paa-vitnemaalet"]?.tittel,
    }));

    return {
      fagkode: fag.kode,
      navn: fag.tittel.find((t: any) => t.spraak === "default")?.verdi,
      fagtype: fag.fagtype?.tittel,
      elev: ordninger.filter((o: any) => o.gjelder === "elev"),
      privatist: ordninger.filter((o: any) => o.gjelder === "privatist"),
      oppgavelaging: fag.oppgave?.beskrivelse.find((t: any) => t.spraak === "default")?.verdi,
      sensur: fag.sensur?.beskrivelse.find((t: any) => t.spraak === "default")?.verdi,
      foersteEksamen: fag["naar-kan-man-ta-eksamen"]?.["foerste-semester"]?.beskrivelse.find((t: any) => t.spraak === "default")?.verdi,
    };
  },
});

export const forklarVerb = createTool({
  id: "forklar_laereplanverb",
  description:
    "Forklarer hva et verb i kompetansemålene betyr ifølge Udir, f.eks. 'gjøre rede for', 'utforske', 'analysere', 'drøfte', 'vurdere'. " +
    "Bruk når eleven lurer på hva et kompetansemål eller en oppgave faktisk ber dem om å gjøre.",
  inputSchema: z.object({
    verb: z.string().min(2).describe("Verbet slik det står i målet, f.eks. 'gjøre rede for'"),
  }),
  execute: async ({ verb }) => {
    const headers = { "User-Agent": "StudentChat/0.0.1", "x-api-key": process.env.GREP_API_KEY ?? "" };
    const res = await fetch("https://data.udir.no/kl06/v201906/verb-lk20", { headers });
    if (!res.ok) throw new Error(`Grep svarte ${res.status} for verblisten.`);
    const list: any = await res.json();

    const q = verb.toLowerCase();
    const matches = list.filter((v: any) => (v.tittel.find((t: any) => t.spraak === "default")?.verdi ?? "").toLowerCase().includes(q));
    if (matches.length === 0) {
      return { funnet: false, tilgjengeligeVerb: list.map((v: any) => v.tittel.find((t: any) => t.spraak === "default")?.verdi) };
    }

    const detaljer = await Promise.all(
      matches.slice(0, 3).map(async (v: any) => (await fetch(v["url-data"], { headers })).json()),
    );
    return {
      funnet: true,
      verb: detaljer.map((v: any) => ({ verb: v.tittel.find((t: any) => t.spraak === "default")?.verdi, betydning: v.beskrivelse.find((t: any) => t.spraak === "default")?.verdi })),
    };
  },
});

export const grepTools = {
  sok_grep: sokGrep,
  hent_fag_i_programomraade: fagIProgramomraade,
  hent_laereplan: laereplan,
  hent_eksamensordning: eksamen,
  forklar_laereplanverb: forklarVerb,
};
