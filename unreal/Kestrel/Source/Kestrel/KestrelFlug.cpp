#include "KestrelFlug.h"
#include "KestrelDaten.h"
#include "KestrelWelt.h"

using Kestrel::Dampf;
using Kestrel::Glatt;

namespace
{
	enum EG { WX, WY, WZ, KX, KY, KZ, AX, AX1, AZ, AZ1, EL, EL1, HX, HX1, HZ, HZ1, KN, KN1, FU, FU1, ANZAHL };
	struct FPose { const TCHAR* Name; double W[ANZAHL]; };
	const FPose POSEN[] = {
#include "KestrelPosen.inl"
	};
	const double* Pose(const TCHAR* Name)
	{
		static TMap<FString, const double*> Buch;
		if (Buch.Num() == 0) for (const FPose& P : POSEN) Buch.Add(P.Name, P.W);
		const double* const* W = Buch.Find(Name);
		return W ? *W : POSEN[0].W;
	}

	constexpr double PI_ = UE_DOUBLE_PI;
	constexpr double FAUST_ZEIT = 2.3, FAUST_SPERRE = 1.3;
	constexpr double SCHENKEL = 0.46, SCHIENBEIN = 0.5, SOHLE = 0.1, HUEFT_TIEFE = 0.06;

	// Aufsetzen, Stand, Abdruck, Abheben, Anfersen, Durchschwingen, Kniehub, Ausgreifen
	const double GEHEN[3][8] = { { 0.42, 0.24, 0, -0.28, -0.24, 0.12, 0.42, 0.5 }, { -0.08, -0.2, -0.1, -0.24, -0.75, -0.95, -0.5, -0.12 }, { 0.1, 0, 0.14, -0.3, -0.25, 0, 0.1, 0.18 } };
	const double RENNEN[3][8] = { { 0.6, 0.3, -0.12, -0.5, -0.3, 0.4, 1.0, 0.9 }, { -0.35, -0.6, -0.36, -0.28, -1.3, -1.9, -1.5, -0.6 }, { 0.08, 0.26, 0.04, -0.6, -0.5, -0.2, 0.1, 0.14 } };
	double Rund(const double* L, double Phase)
	{
		const double Bei = (Phase - FMath::FloorToDouble(Phase)) * 8;
		const int32 I = static_cast<int32>(Bei) % 8;
		const double K = Bei - FMath::FloorToDouble(Bei);
		const double A = L[(I + 7) % 8], B = L[I], C = L[(I + 1) % 8], D = L[(I + 2) % 8];
		return B + 0.5 * K * (C - A + K * (2 * A - 5 * B + 4 * C - D + K * (3 * (B - C) + D - A)));
	}
	double Klemm(double X, double A, double B) { return FMath::Clamp(X, A, B); }
	double Misch(double A, double B, double K) { return A + (B - A) * K; }
	double Schwank(double T, double Saat) { return (FMath::Sin(T * 1.13 + Saat * 7.1) + FMath::Sin(T * 1.93 + Saat * 3.7) * 0.6 + FMath::Sin(T * 3.17 + Saat) * 0.35) / 1.95; }
	double Schrittlaenge(double Pace) { return Misch(1.7, 4.4, Klemm(Pace, 0, 1)); }

	void Gang(double* Ziel, double Weg, double Pace, double Gewicht)
	{
		const double Lauf = Klemm((Pace - 0.25) / 0.6, 0, 1);
		auto Bein = [&](int32 Was, double Phase) { return Misch(Rund(GEHEN[Was], Phase), Rund(RENNEN[Was], Phase), Lauf); };
		auto Setz = [&](int32 G, double W) { Ziel[G] = Misch(Ziel[G], W, Gewicht); };
		for (int32 I = 0; I < 2; I++)
		{
			const double Phase = Weg + (I ? 0 : 0.5);
			Setz(HX + I, Bein(0, Phase));
			Setz(KN + I, Bein(1, Phase));
			Setz(FU + I, Bein(2, Phase));
			Setz(HZ + I, 0.04);
			const double Schwung = Bein(0, Phase + 0.5) - 0.2;
			Setz(AX + I, Schwung * Misch(0.7, 1.25, Lauf));
			Setz(AZ + I, Misch(0.12, 0.2, Lauf));
			Setz(EL + I, Misch(0.3, 1.45, Lauf) + Schwung * Misch(0.2, 0.35, Lauf));
		}
		const double Dreh = FMath::Sin(Weg * PI_ * 2 + 0.5) * Misch(0.09, 0.26, Lauf);
		Setz(WX, -Misch(0.04, 0.24, Lauf));
		Setz(WY, Dreh);
		Setz(WZ, FMath::Cos(Weg * PI_ * 2) * Misch(0.03, 0.05, Lauf));
		Setz(KX, Misch(0.02, 0.2, Lauf));
		Setz(KY, -Dreh * 0.8);
	}

	FQuat DX(double W) { return FQuat(FVector(1, 0, 0), W); }
	FQuat DY(double W) { return FQuat(FVector(0, 1, 0), W); }
	FQuat DZ(double W) { return FQuat(FVector(0, 0, 1), W); }
	// Weiter außen liegende Gelenke folgen träger
	double Nachlauf(int32 G) { return G < 3 ? 1.15 : G < 6 ? 1.2 : G < EL ? 1 : G < KN ? 0.85 : G < FU ? 0.75 : 0.8; }
}

double FKFeder::Zieh(double Ziel, double Haerte, double Daempfung, double Dt)
{
	const int32 Schritte = FMath::CeilToInt32(Dt / 0.01);
	const double H = Schritte ? Dt / Schritte : 0;
	for (int32 I = 0; I < Schritte; I++)
	{
		V += (Haerte * Haerte * (Ziel - X) - 2 * Daempfung * Haerte * V) * H;
		X += V * H;
	}
	return X;
}

void FKWerte::Lies(const TSharedPtr<FJsonObject>& O)
{
	*this = FKWerte();
	struct FFeld { const TCHAR* Was; double* Wert; };
	const FFeld Felder[] = {
		{ TEXT("walkSpeed"), &Gehen }, { TEXT("flySpeed"), &Fliegen }, { TEXT("boostSpeed"), &Schub }, { TEXT("climbSpeed"), &Steigen }, { TEXT("accel"), &Traegheit },
		{ TEXT("landSpeed"), &Landen }, { TEXT("boostDrain"), &SchubKosten }, { TEXT("recharge"), &Laden }, { TEXT("shotCost"), &SchussKosten }, { TEXT("shotCooldown"), &SchussPause },
		{ TEXT("shotSpeed"), &SchussTempo }, { TEXT("shotLife"), &SchussLeben }, { TEXT("launchCharge"), &Hocke }, { TEXT("launchSpeed"), &Start }, { TEXT("sonicSpeed"), &Knall },
		{ TEXT("hyperSpeed"), &Ueberschall }, { TEXT("hyperDrain"), &UeberschallKosten }, { TEXT("rollTime"), &RolleZeit }, { TEXT("rollKick"), &RolleStoss }, { TEXT("shotSize"), &SchussGroesse } };
	for (const FFeld& F : Felder) *F.Wert = Kestrel::Zahl(O, F.Was, *F.Wert);
}

FKestrelFlug::FKestrelFlug()
{
	for (int32 I = 0; I < 2; I++) Schulter[I] = Ellbogen[I] = Huefte[I] = Knie[I] = Fuss[I] = FQuat::Identity;
	const double* P = Pose(TEXT("stand"));
	for (int32 G = 0; G < ANZAHL; G++) Gelenke[G].X = G == AZ || G == HZ ? -P[G] : P[G];
}

double FKestrelFlug::Anzeige(double T) { return T * Misch(1, 343 / MACH, Glatt(T, 100, MACH)); }

void FKestrelFlug::Setze(const FVector& Wo, double Blick)
{
	Ort = Wo;
	Richtung = Blick;
	Tempo = LetztesTempo = Beschleunigung = FVector::ZeroVector;
	bFliegt = bSchub = bUeberschall = bMach = bKnall = false;
	Hocke = StartZeit = LandeZeit = RollZeit = FaustZeit = Verschmolzen = 0;
	Energie = 100;
}

void FKestrelFlug::Stopp()
{
	if (!bUeberschall) return;
	bUeberschall = bMach = false;
	Melde(EKEreignis::RaketeAus);
}

FString FKestrelFlug::Ueber()
{
	if (bUeberschall) { Stopp(); return FString(); }
	if (Werte.Ueberschall <= 0) return Name + TEXT(" ist zu schwer für Überschall");
	if (!bFliegt) return TEXT("Für Überschall erst abheben");
	if (bErschoepft || Energie < 25) return TEXT("Zu wenig Energie für Überschall");
	bUeberschall = true;
	Melde(EKEreignis::Rakete);
	return FString();
}

void FKestrelFlug::Rolle(int32 Seite)
{
	if (!bFliegt || RollZeit > 0) return;
	RollZeit = Werte.RolleZeit;
	RollSeite = Seite;
	Tempo.X += FMath::Cos(Richtung) * Seite * Werte.RolleStoss;
	Tempo.Z -= FMath::Sin(Richtung) * Seite * Werte.RolleStoss;
	Melde(EKEreignis::Rolle);
}

bool FKestrelFlug::Schiesse()
{
	if (Pause > 0 || Energie < Werte.SchussKosten) return false;
	Pause = Werte.SchussPause;
	ZielZeit = 0.35;
	Energie -= Werte.SchussKosten;
	Schussseite = -Schussseite;
	Melde(EKEreignis::Schuss);
	return true;
}

// Volles Tempo, vor dem Kartenrand rechtzeitig langsamer
double FKestrelFlug::Grenze() const
{
	const double T = FMath::Min((Tempo.X > 0 ? Welt->GrenzeX - Ort.X : Welt->GrenzeX + Ort.X) / FMath::Max(1.0, FMath::Abs(Tempo.X)),
		(Tempo.Z > 0 ? Welt->GrenzeZ - Ort.Z : Ort.Z - Welt->GrenzeWest) / FMath::Max(1.0, FMath::Abs(Tempo.Z)));
	return Misch(Werte.Schub, Klemm(T * Schnelle() * 0.9, Werte.Schub, FMath::Max(Werte.Schub, Werte.Ueberschall)), Verschmolzen);
}

void FKestrelFlug::Schritt(double Dt, FKEingabe E, double Gier, double Nick)
{
	if (!Welt || Dt <= 0) return;
	Zeit += Dt;
	if (bUeberschall)
	{
		if (!bFliegt || E.Vor < 0 || bErschoepft) Stopp();
		else { E.Vor = 1; E.bSchub = true; }
	}
	Verschmolzen = bFliegt ? Klemm(Verschmolzen + (bUeberschall ? Dt : -Dt) / 0.9, 0, 1) : 0;
	if (FaustZeit > FAUST_SPERRE) E = FKEingabe();
	else if (E.Vor != 0 || E.Rechts != 0 || E.Hoch > 0) FaustZeit = FMath::Min(FaustZeit, 0.4); // zügig aufstehen
	for (double* T : { &Pause, &ZielZeit, &StartZeit, &LandeZeit, &FaustZeit, &RollZeit }) *T = FMath::Max(0.0, *T - Dt);
	Bewege(Dt, E, Gier, Nick);
	Beseele(Dt, E, Gier, Nick);
}

void FKestrelFlug::Bewege(double Dt, const FKEingabe& E, double Gier, double Nick)
{
	const bool bBewegt = E.Vor != 0 || E.Rechts != 0;
	// Start: kurze Hocke, dann Knall. Einmal angetippt, läuft er durch
	if (!bFliegt)
	{
		if (Hocke == 0 && (E.Hoch > 0 || (E.bSchub && bBewegt && !bErschoepft))) Hocke = 0.0001;
		if (Hocke > 0 && (Hocke += Dt) >= Werte.Hocke)
		{
			Hocke = 0;
			bFliegt = true;
			StartZeit = 0.55;
			LandeZeit = 0;
			Melde(EKEreignis::Start);
			Tempo.Y = Werte.Start;
			Ort.Y += 0.15;
		}
	}

	if (Energie <= 0) bErschoepft = true;
	if (Energie > 25) bErschoepft = false;
	bSchub = bFliegt && E.bSchub && bBewegt && !bErschoepft;
	Energie = Klemm(Energie + (bUeberschall ? -Werte.UeberschallKosten : bSchub ? -Werte.SchubKosten : Werte.Laden) * Dt, 0, 100);

	const double Blick = bFliegt ? Nick : 0;
	FVector Ziel = FVector(-FMath::Sin(Gier) * FMath::Cos(Blick), FMath::Sin(Blick), -FMath::Cos(Gier) * FMath::Cos(Blick)) * E.Vor + FVector(FMath::Cos(Gier), 0, -FMath::Sin(Gier)) * E.Rechts;
	if (Ziel.SizeSquared() > 1) Ziel.Normalize();
	Ziel *= !bFliegt ? Werte.Gehen : bUeberschall ? Grenze() : bSchub ? Werte.Schub : Werte.Fliegen;
	if (bFliegt) Ziel.Y += E.Hoch * Werte.Steigen;
	if (Hocke > 0) Ziel *= 0.3;

	const double Rate = bFliegt ? Werte.Traegheit : bBewegt ? 12 : 9;
	if (bUeberschall)
	{
		// Tempo baut sich langsam auf, die Richtung folgt dem Blick trotzdem zügig
		const double Pace = Dampf(Schnelle(), Ziel.Size(), 1.5, Dt);
		Tempo = FMath::Lerp(Tempo.GetSafeNormal(), Ziel.GetSafeNormal(), 1 - FMath::Exp(-3.6 * Dt)).GetSafeNormal() * Pace;
	}
	else
	{
		Tempo.X = Dampf(Tempo.X, Ziel.X, Rate, Dt);
		Tempo.Z = Dampf(Tempo.Z, Ziel.Z, Rate, Dt);
		Tempo.Y = bFliegt ? Dampf(Tempo.Y, Ziel.Y, Rate, Dt) : 0;
	}
	const double Pace = Schnelle();

	// Bei hohem Tempo in kleinen Schritten, damit keine Wand übersprungen wird
	const int32 Schritte = FMath::Max(1, FMath::CeilToInt32(Pace * Dt / 0.8));
	for (int32 I = 0; I < Schritte; I++)
	{
		Ort += Tempo * (Dt / Schritte);
		Welt->Stosse(Ort, Tempo, 0.7 * Gross, (bFliegt ? 2.35 : 1.9) * Gross);
		if (bFliegt) Ort.Y = FMath::Max(Ort.Y, Welt->Boden(Ort.X, Ort.Z, Ort.Y));
	}
	if (bUeberschall && Pace > 110 && Schnelle() < Pace * 0.6)
	{
		Stopp();
		Melde(EKEreignis::Aufprall);
	}

	const double Boden = Welt->Boden(Ort.X, Ort.Z, Ort.Y);
	const bool bWasser = Welt->Wasser(Ort.X, Ort.Z) && Boden < 2;
	Hoehe = Ort.Y - Boden;
	if (bFliegt)
	{
		if (Ort.Y <= Boden + 0.05)
		{
			const double Wucht = FMath::Max(0.0, -Tempo.Y);
			Ort.Y = Boden;
			Tempo.Y = FMath::Max(0.0, Tempo.Y);
			const double Flach = FMath::Sqrt(Tempo.X * Tempo.X + Tempo.Z * Tempo.Z);
			if (!bWasser && E.Hoch <= 0 && (Wucht > 26 || (Pace > 50 && Wucht > 14)))
			{
				Stopp();
				bFliegt = bSchub = false;
				RollZeit = LandeZeit = Verschmolzen = 0;
				FaustZeit = FAUST_ZEIT;
				Tempo = FVector::ZeroVector;
				Melde(EKEreignis::Faust, Klemm(Pace / 120, 0.5, 1));
			}
			else if (!bWasser && E.Hoch <= 0 && !bSchub && Flach < Werte.Landen)
			{
				bFliegt = false;
				RollZeit = 0;
				const double Staerke = Klemm(Wucht / 18, 0, 1);
				if (Staerke > 0.4) LandeZeit = 0.95;
				Melde(EKEreignis::Landung, Staerke);
			}
		}
	}
	else if (bWasser || Ort.Y - Boden > 1.5) { bFliegt = true; Hocke = 0; } // über Kante oder Ufer fangen die Triebwerke ab
	else Ort.Y = Boden;

	if (!bKnall && bSchub && Schnelle() > Werte.Knall) { bKnall = true; Melde(EKEreignis::Knall); }
	else if (Schnelle() < Werte.Knall * 0.75) bKnall = false;
	if (bUeberschall && !bMach && Schnelle() > MACH) { bMach = true; Melde(EKEreignis::Mach); }
}

void FKestrelFlug::Beseele(double Dt, const FKEingabe& E, double Gier, double Nick)
{
	const FVector& V = Tempo;
	const double Flach = FMath::Sqrt(V.X * V.X + V.Z * V.Z);
	const bool bBewegt = E.Vor != 0 || E.Rechts != 0;
	const double T = Zeit;

	// Im Flug in Blickrichtung, am Boden in Laufrichtung drehen
	const double Will = !bFliegt && bBewegt ? FMath::Atan2(-V.X, -V.Z) : Gier;
	const double Abweichung = FMath::Atan2(FMath::Sin(Will - Richtung), FMath::Cos(Will - Richtung));
	double Dreh = 0;
	if (bFliegt || bBewegt) { Dreh = Abweichung * (1 - FMath::Exp(-9 * Dt)); Richtung += Dreh; }
	Drehrate = Dampf(Drehrate, Dreh / Dt, 8, Dt);

	const double S = FMath::Sin(Richtung), C = FMath::Cos(Richtung);
	const double Voraus = -V.X * S - V.Z * C;
	const double Seitlich = V.X * C - V.Z * S;
	const FVector A = (V - LetztesTempo) / Dt;
	Beschleunigung.X = Dampf(Beschleunigung.X, Klemm(A.X * C - A.Z * S, -80, 80), 10, Dt);
	Beschleunigung.Y = Dampf(Beschleunigung.Y, Klemm(A.Y, -80, 80), 10, Dt);
	Beschleunigung.Z = Dampf(Beschleunigung.Z, Klemm(-A.X * S - A.Z * C, -80, 80), 10, Dt);
	LetztesTempo = V;
	const FVector& B = Beschleunigung;

	const double Entlang = Voraus * FMath::Cos(Nick) + V.Y * FMath::Sin(Nick);
	const double Bremsen = bFliegt && E.Vor <= 0 ? Klemm((-B.Z - 6) / 35, 0, 1) : 0;
	const double Schnell = bFliegt ? Glatt(Entlang, 7, 28) * (1 - Bremsen * 0.9) : 0;
	const double Stoss = bSchub ? Glatt(Entlang, 30, 60) : 0;
	const double Schwer = bFliegt ? 1 - Schnell : 0;
	const double Steigung = FMath::Atan2(V.Y, FMath::Max(FMath::Abs(Voraus), 0.5));
	if (bSchub && Zuendung == 0) Ballen = 0.2;
	Zuendung = bSchub ? Zuendung + Dt : 0;
	Ballen = FMath::Max(0.0, Ballen - Dt);
	Ruhig = bSchub && FMath::Abs(Drehrate) < 0.5 && E.Rechts == 0 ? Ruhig + Dt : 0;
	double Lauf = 0, Still = 0;

	// ---- Zielhaltung mischen ----
	double Ziel[ANZAHL];
	FMemory::Memcpy(Ziel, Pose(!bFliegt ? TEXT("stand") : bGleiten ? TEXT("glide") : TEXT("hover")), sizeof(Ziel));
	auto Mix = [&](const TCHAR* Welche, double Gewicht)
	{
		if (Gewicht <= 0) return;
		const double* P = Pose(Welche);
		for (int32 G = 0; G < ANZAHL; G++) Ziel[G] = Misch(Ziel[G], P[G], Gewicht);
	};
	if (bFliegt)
	{
		Mix(TEXT("cruise"), Schnell);
		Mix(TEXT("climb"), Schwer * Glatt(V.Y, 4, 15));
		Mix(TEXT("sink"), Schwer * Glatt(-V.Y, 3, 14));
		Mix(TEXT("reverse"), Glatt(-Voraus, 5, 22));
		Mix(TEXT("dive"), Schnell * Glatt(-Steigung, 0.45, 1.05));
		Mix(TEXT("boost"), Stoss);
		const double Greifen = Stoss * Glatt(Ruhig, 1.4, 2.1);
		Mix(TEXT("reach"), Greifen);
		Still = Glatt(Greifen, 0, 0.6);
		Mix(TEXT("coil"), Glatt(Ballen, 0, 0.14) * 0.85);
		Mix(TEXT("rocket"), Verschmolzen);
		Mix(TEXT("touchdown"), Schwer * Glatt(-V.Y, 3, 10) * (1 - Glatt(Hoehe, 3, 8)));
		Mix(TEXT("brake"), Bremsen);
		Mix(TEXT("launch"), Glatt(StartZeit, 0, 0.3) * (1 - Schnell));
		if (bAnziehen) Mix(TEXT("tuck"), Glatt(StartZeit, 0.3, 0.42));
		if (RollZeit > 0)
		{
			const double Fertig = 1 - RollZeit / Werte.RolleZeit;
			Mix(TEXT("roll"), 0.95 * (1 - Glatt(Fertig, 0.62, 0.85)));
			Mix(TEXT("rollOut"), Glatt(Fertig, 0.6, 0.82) * (1 - Glatt(Fertig, 0.9, 1) * 0.5));
		}
		if (bSohlen) Ziel[FU] = Ziel[FU1] = Ziel[FU] * 0.15; // Sohlendüsen zeigen in Verlängerung der Beine
	}
	else
	{
		const double Pace = Klemm(Flach / Werte.Gehen, 0, 1.2);
		Lauf = Glatt(Flach, 0.4, 2.5);
		Schrittweg += Flach * (Voraus < -0.5 ? -1 : 1) * Dt / Schrittlaenge(Pace);
		Gang(Ziel, Schrittweg, Pace, Lauf);
		Muessig = Flach < 0.4 && !bBewegt && ZielZeit <= 0 ? Muessig + Dt : 0;
		const double Ruhe = 1 - Lauf;
		const double Verlagern = FMath::Sin(T * 0.55) * Ruhe, Atem = FMath::Sin(T * 1.7) * Ruhe;
		Ziel[WX] += Atem * 0.022;
		Ziel[WZ] += Verlagern * 0.045;
		Ziel[HZ] += Verlagern * 0.035;
		Ziel[HZ1] -= Verlagern * 0.035;
		Ziel[KN] -= FMath::Max(0.0, Verlagern) * 0.12;
		Ziel[HX] += FMath::Max(0.0, Verlagern) * 0.06;
		Ziel[KN1] -= FMath::Max(0.0, -Verlagern) * 0.12;
		Ziel[HX1] += FMath::Max(0.0, -Verlagern) * 0.06;
		for (int32 I = 0; I < 2; I++) Ziel[AZ + I] += Atem * 0.03;
		if (Muessig > 2)
		{
			Ziel[KY] += Schwank(T * 0.35, 13) * 0.45 * Glatt(Muessig, 2, 4);
			const double Runde = FMath::Fmod(Muessig, 17.0);
			Mix(TEXT("gauntlet"), Glatt(Runde, 7, 7.7) * (1 - Glatt(Runde, 9.6, 10.4)));
			Mix(TEXT("loosen"), Glatt(Runde, 13, 13.5) * (1 - Glatt(Runde, 14.4, 15.2)));
		}
		Mix(TEXT("skid"), !bBewegt ? Glatt(Flach, 1.5, 6) : 0);
		Mix(TEXT("crouch"), Hocke > 0 ? 1 : 0);
		Mix(TEXT("land"), Hocke > 0 ? 0 : Glatt(LandeZeit, 0, 0.35) * (bBewegt ? 0.35 : 1));
		Mix(TEXT("hero"), Hocke > 0 ? 0 : Glatt(FaustZeit, 0, 0.7));
	}

	// ---- Neigung und Kurvenlage ----
	double Neig, Quer;
	if (bFliegt)
	{
		Neig = Misch(Klemm(Voraus / Werte.Fliegen, -0.6, 1) * 0.55, PI_ / 2 - Steigung - 0.14, Schnell) - Bremsen * 0.5;
		Neig += (Schwank(T * 0.9, 4) * 0.05 + Buckel) * Schwer;
		Quer = Klemm(Seitlich / Werte.Fliegen, -1, 1) * 0.55 - Drehrate * Misch(0.1, 0.42, Schnell);
		Quer = Klemm(Quer, -1.25, 1.25) + Schwank(T * 0.8, 9) * 0.06 * Schwer;
	}
	else
	{
		Neig = Lauf * 0.1 + Klemm(B.Z * 0.006, -0.16, 0.2);
		Quer = Klemm(-Drehrate * 0.05, -0.28, 0.28) * Lauf;
	}
	const double Wucht = bFliegt ? Misch(5.5, 10, Schnell) : 14;
	Neigung.Zieh(Neig, Wucht, 0.72, Dt);
	Querlage.Zieh(Quer, Wucht, 0.68, Dt);

	// ---- Trägheit: Brust führt, Beine kommen nach ----
	if (bFliegt)
	{
		Ziel[WX] -= Klemm(Neigung.V * 0.1, -0.35, 0.35) - FMath::Sin(T * 2.3 + 0.8) * 0.025 * Schnell;
		Ziel[WZ] -= Klemm(Querlage.V * 0.09 + B.X * 0.004, -0.35, 0.35);
		Ziel[WY] += Klemm(Drehrate * 0.12, -0.4, 0.4);
		Ziel[KX] += Klemm(Neigung.X * 0.62, -0.5, 1.15);
		Ziel[KZ] += Klemm(Querlage.X * 0.45, -0.5, 0.5);
		for (int32 I = 0; I < 2; I++)
		{
			const double Se = I ? 1 : -1;
			Ziel[HX + I] += Klemm(Neigung.V * 0.2 - B.Z * 0.007, -0.6, 0.7);
			Ziel[HZ + I] = Se * Ziel[HZ + I] + Klemm(-Drehrate * 0.12 - B.X * 0.007, -0.4, 0.4);
			Ziel[KN + I] -= Klemm(FMath::Abs(B.Y) * 0.008 + FMath::Abs(Drehrate) * 0.1, 0, 0.45);
			Ziel[AZ + I] += Klemm(-B.Y * 0.008, -0.25, 0.45) + Klemm(Se * Querlage.X * 0.3, -0.08, 0.4);
			Ziel[AX + I] += Klemm(-B.Z * 0.005, -0.35, 0.35) * (1 - Bremsen);
			Ziel[AX + I] += Schwank(T * 1.3, I + 1) * 0.16 * Schwer;
			Ziel[AZ + I] += Schwank(T * 1.1, I + 11) * 0.12 * Schwer;
			Ziel[EL + I] += (Schwank(T * 1.6, I + 5) * 0.16 + FMath::Sin(T * 34 + I * 2) * 0.025) * Schwer;
			Ziel[HX + I] += Schwank(T * 1.0, I + 21) * 0.13 * Schwer;
			Ziel[KN + I] += (Schwank(T * 1.4, I + 31) * 0.16 + FMath::Sin(T * 29 + I) * 0.015) * Schwer;
			Ziel[FU + I] += Schwank(T * 2.1, I + 41) * 0.14 * Schwer;
			const double Welle = Schnell * (1 - Stoss * 0.6);
			Ziel[HX + I] += FMath::Sin(T * 2.3 + I * 0.9) * 0.07 * Welle;
			Ziel[KN + I] -= (0.5 + 0.5 * FMath::Sin(T * 2.3 + I * 0.9 - 0.9)) * 0.14 * Welle + Klemm(Se * Querlage.X * 0.6, 0, 0.6) * Schnell;
			Ziel[HZ + I] -= Klemm(Seitlich * 0.013, -0.32, 0.32) * Schwer;
			Ziel[FU + I] += FMath::Sin(T * 21 + I * 1.7) * 0.03 * Schnell;
			Ziel[HX + I] += FMath::Sin(T * 5.3 + I * 2.4) * 0.035 * Schnell;
			for (const int32 G : { HX, HZ, KN }) Ziel[G + I] *= 1 - Verschmolzen;
		}
	}
	else Ziel[HZ] *= -1;
	Ziel[AZ] *= -1;
	if (!bFliegt || Schwer > 0.5) Ziel[KY] += Klemm(Abweichung, -0.9, 0.9) * 0.7;

	// Zielender Arm zeigt nach vorn, egal wie der Körper liegt
	const int32 Zielt = ZielZeit > 0 ? (Schussseite < 0 ? 0 : 1) : -1;
	if (Zielt >= 0)
	{
		Ziel[AX + Zielt] = PI_ / 2 + Neigung.X + Nick - Ziel[WX];
		Ziel[AZ + Zielt] = 0;
		Ziel[EL + Zielt] = 0.05;
	}

	// ---- Federn anziehen und Gelenke setzen ----
	const bool bFlink = Hocke > 0 || LandeZeit > 0.6 || FaustZeit > FAUST_SPERRE;
	const double Haerte = bFlink ? 26 : bFliegt ? Misch(8.5, 14, Schnell) : 19;
	const double Daempfung = bFlink ? 0.85 : bFliegt ? Misch(0.5, 0.68, Schnell) : 0.8;
	double J[ANZAHL];
	for (int32 G = 0; G < ANZAHL; G++)
	{
		const bool bArm = Zielt >= 0 && (G == AX + Zielt || G == AZ + Zielt || G == EL + Zielt);
		J[G] = Gelenke[G].Zieh(Ziel[G], bArm ? 24 : Misch(Haerte * Nachlauf(G), 46, Lauf), bArm ? 0.9 : Misch(Daempfung, 0.9, Lauf), Dt);
	}
	SetzeGelenke(J);

	const double Drall = RollZeit > 0 ? Glatt(1 - RollZeit / Werte.RolleZeit, 0, 1) * PI_ * 2 * RollSeite : 0;
	Rumpf = DY(Richtung) * DZ(-Querlage.X - Drall) * DX(-Neigung.X);
	const double Hops = FMath::Max(0.0, FMath::Sin((Schrittweg * 2 - 0.7) * PI_ * 2)) * 0.07 * Lauf * Glatt(Flach, 4, 9);
	Durchhang.Zieh(bFliegt ? Klemm(-B.Y * 0.012, -0.5, 0.4) : 0, 6, 0.45, Dt);
	InLuft = Dampf(InLuft, bFliegt ? 1 : 0, bFliegt ? 10 : 30, Dt);
	const double Schweben = 1.15 + Durchhang.X + (Schwank(T * 1.2, 2) * 0.16 + FMath::Sin(T * 31) * 0.006) * Schwer;
	RumpfOrt = FVector(Schwank(T * 0.7, 6) * 0.12 * Schwer, Misch(StandHoehe() + Hops, Schweben, InLuft), Schwank(T * 0.6, 8) * 0.1 * Schwer);
	if (FaustZeit > 0) Faustschlag(Glatt(FaustZeit, 0.25, 0.75));

	// ---- Schub der Düsen ----
	Leise[0] = Dampf(Leise[0], 0, 16, Dt);
	Leise[1] = Still;
	double Soll = Hocke > 0 ? 0.35 : 0;
	if (bFliegt)
	{
		Soll = 0.55 + Schwank(T * 2.2, 3) * 0.12 + Klemm(B.Y * 0.02, -0.3, 0.5);
		Soll = Misch(Soll, 0.95, Schnell) + Stoss * 1.5 + Bremsen * 0.5 + Glatt(StartZeit, 0, 0.5) * 2;
	}
	Kraft = Dampf(Kraft, Soll, 14, Dt);
}

void FKestrelFlug::SetzeGelenke(const double* J)
{
	Taille = DX(J[WX]) * DY(J[WY]) * DZ(J[WZ]);
	Kopf = DY(J[KY]) * DX(J[KX]) * DZ(J[KZ]);
	for (int32 I = 0; I < 2; I++)
	{
		const double Se = I ? 1 : -1;
		Schulter[I] = DZ(J[AZ + I] + Se * ArmWeit * FMath::Max(0.0, FMath::Cos(J[AX + I]))) * DX(J[AX + I]);
		EllbogenWinkel[I] = FMath::Max(0.0, J[EL + I]);
		Ellbogen[I] = DX(EllbogenWinkel[I]);
		HueftWinkel[I] = J[HX + I];
		Huefte[I] = DZ(J[HZ + I] + Se * BeinWeit * (1 - Verschmolzen)) * DX(J[HX + I]);
		KnieWinkel[I] = FMath::Min(0.0, J[KN + I]);
		Knie[I] = DX(KnieWinkel[I]);
		Fuss[I] = DX(Klemm(J[FU + I], -1.3, 0.8));
	}
	HuefteX = Misch(0.106 * Stand, 0.075, Verschmolzen);
}

// Hüfthöhe am Boden aus der Beinstellung, damit immer ein Fuß oder Knie aufsitzt
double FKestrelFlug::StandHoehe() const
{
	double Hoch = 0;
	for (int32 I = 0; I < 2; I++)
		Hoch = FMath::Max(Hoch, HUEFT_TIEFE + SCHENKEL * FMath::Cos(HueftWinkel[I]) + FMath::Max(SCHIENBEIN * FMath::Cos(HueftWinkel[I] + KnieWinkel[I]) + SOHLE, 0.1));
	return Hoch;
}

// Rechte Faust auf den Boden setzen, etwas vor und neben dem Knie
void FKestrelFlug::Faustschlag(double Gewicht)
{
	if (Gewicht <= 0) return;
	const FVector Faust = DY(Richtung).RotateVector(FVector(0.3, 0.05, -0.62)) / Gross;
	const FVector InBrust = Taille.UnrotateVector(Rumpf.UnrotateVector(Faust - RumpfOrt) - TailleOrt);
	FVector Hin = InBrust - SchulterOrt[1];
	const double Oben = 0.36, Unten = 0.4, Weit = FMath::Max(0.001, Hin.Size());
	const FVector Zu = Hin / Weit;
	FVector Pol(1, 0.2, 0.3);
	Pol = (Pol - Zu * FVector::DotProduct(Pol, Zu)).GetSafeNormal();
	const double Winkel = FMath::Acos(Klemm((Oben * Oben + Weit * Weit - Unten * Unten) / (2 * Oben * Weit), -1, 1));
	const FVector Erst = Zu * FMath::Cos(Winkel) + Pol * FMath::Sin(Winkel);
	const FVector Zweit = (Hin - Erst * Oben).GetSafeNormal();
	const double Beuge = FMath::Acos(Klemm(FVector::DotProduct(Erst, Zweit), -1, 1));
	// Der Arm zeigt nach -Y, der Ellbogen beugt um X. Erst Y auf die Armrichtung legen, dann um sie drehen, bis Z stimmt
	const FVector Y = -Erst;
	const FVector Z = -(Zweit - Erst * FVector::DotProduct(Zweit, Erst)).GetSafeNormal();
	const FQuat Kipp = FQuat::FindBetweenNormals(FVector(0, 1, 0), Y);
	const FVector Zjetzt = Kipp.RotateVector(FVector(0, 0, 1));
	const double Rest = FMath::Atan2(FVector::DotProduct(FVector::CrossProduct(Zjetzt, Z), Y), FVector::DotProduct(Zjetzt, Z));
	Schulter[1] = FQuat::Slerp(Schulter[1], FQuat(Y, Rest) * Kipp, Gewicht);
	Ellbogen[1] = DX(Misch(EllbogenWinkel[1], Beuge, Gewicht));
}
