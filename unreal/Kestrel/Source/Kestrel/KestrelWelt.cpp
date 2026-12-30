#include "KestrelWelt.h"
#include "KestrelDaten.h"

namespace
{
	constexpr double ZELLE = 40;
	constexpr double RAND = 6;          // so weit reicht eine Figur samt Radius höchstens über ihre Zelle hinaus
	constexpr double SCHWEBE = 1.6;     // so hoch schwebt die Figur mindestens über Wasser

	struct FRahmen { double X, Z, C, S; };
	FRahmen ZumKasten(const FKKasten& B, double X, double Z)
	{
		const double DX = X - B.X, DZ = Z - B.Z, C = FMath::Cos(B.Winkel), S = FMath::Sin(B.Winkel);
		return { DX * C - DZ * S, DX * S + DZ * C, C, S };
	}
	bool ImKasten(const FKKasten& B, double X, double Z)
	{
		const FRahmen P = ZumKasten(B, X, Z);
		return FMath::Abs(P.X) < B.HX && FMath::Abs(P.Z) < B.HZ;
	}
	double RadiusBei(const FKTurm& T, double Y) { return FMath::Lerp(T.Fuss, T.Spitze, FMath::Clamp((Y - T.Unten) / FMath::Max(0.001, T.Oben - T.Unten), 0.0, 1.0)); }

	void Bremse(FVector& Tempo, double NX, double NZ)
	{
		const double Hinein = Tempo.X * NX + Tempo.Z * NZ;
		if (Hinein < 0) { Tempo.X -= NX * Hinein; Tempo.Z -= NZ * Hinein; }
	}

	struct FUmriss { double D, NX, NZ; };
	// Abstand zum Umriss in Höhe Y, innen negativ; false = weiter weg als Nah
	bool Umriss(const FKKoerper& K, double X, double Z, double Y, double Nah, FUmriss& Aus)
	{
		if (K.Ringe.Num() < 2 || FMath::Square(X - K.X) + FMath::Square(Z - K.Z) > FMath::Square(K.Weite + Nah)) return false;
		int32 I = 1;
		while (I < K.Ringe.Num() - 1 && Y > K.Ringe[I].Y) I++;
		const FKRing& Tief = K.Ringe[I - 1];
		const FKRing& Hoch = K.Ringe[I];
		const double Dick = Hoch.Y - Tief.Y;
		const double T = FMath::Clamp((Y - Tief.Y) / (Dick != 0 ? Dick : 1), 0.0, 1.0);
		const int32 Anzahl = FMath::Min(Tief.Punkte.Num(), Hoch.Punkte.Num());
		if (Anzahl < 3) return false;
		auto Bei = [&](int32 N) { return FMath::Lerp(Tief.Punkte[N], Hoch.Punkte[N], T); };
		bool bInnen = false;
		double Beste = TNumericLimits<double>::Max();
		FVector2D Zum(0, 0), Kante(1, 0), A = Bei(Anzahl - 1);
		for (int32 N = 0; N < Anzahl; N++)
		{
			const FVector2D C = Bei(N);
			const FVector2D D = C - A;
			const double Lang2 = D.SizeSquared();
			const double S = FMath::Clamp(((X - A.X) * D.X + (Z - A.Y) * D.Y) / (Lang2 > 0 ? Lang2 : 1), 0.0, 1.0);
			const FVector2D O(X - A.X - D.X * S, Z - A.Y - D.Y * S);
			if (O.SizeSquared() < Beste) { Beste = O.SizeSquared(); Zum = O; Kante = FVector2D(D.Y, -D.X); }
			if ((A.Y > Z) != (C.Y > Z) && X < A.X + D.X * (Z - A.Y) / D.Y) bInnen = !bInnen;
			A = C;
		}
		const double D = FMath::Sqrt(Beste);
		const double Zeichen = bInnen ? -1 : 1;
		const bool bFlach = D < 1e-4;
		const double Lang = bFlach ? FMath::Max(1e-6, Kante.Size()) : D;
		Aus = { D * Zeichen, bFlach ? Kante.X / Lang : Zum.X / Lang * Zeichen, bFlach ? Kante.Y / Lang : Zum.Y / Lang * Zeichen };
		if (K.Loch > 0)
		{
			const double R = FMath::Max(0.001, FVector2D(X - K.X, Z - K.Z).Size());
			if (K.Loch - R > Aus.D) Aus = { K.Loch - R, (K.X - X) / R, (K.Z - Z) / R };
		}
		return Aus.D <= Nah;
	}
}

bool FKestrelWelt::Lade(const TSharedPtr<FJsonObject>& Stadt, const TArray<uint8>& Topf)
{
	using namespace Kestrel;
	const TSharedPtr<FJsonObject>* O = nullptr;
	if (!Stadt.IsValid() || !Stadt->TryGetObjectField(TEXT("raster"), O)) return false;
	X0 = Zahl(*O, TEXT("x0"));
	Z0 = Zahl(*O, TEXT("z0"));
	NX = static_cast<int32>(Zahl(*O, TEXT("nx")));
	NZ = static_cast<int32>(Zahl(*O, TEXT("nz")));
	const int16* H = Feld<int16>(Topf, Zahl(*O, TEXT("ort"), -1), static_cast<int64>(NX) * NZ);
	if (!H) return false;
	Hoehen.Append(H, NX * NZ);

	if (Stadt->TryGetObjectField(TEXT("grenzen"), O)) { GrenzeX = Zahl(*O, TEXT("x"), 930); GrenzeZ = Zahl(*O, TEXT("z"), 680); GrenzeWest = Zahl(*O, TEXT("west"), -900); }
	Decke = Zahl(Stadt, TEXT("decke"), 330);

	auto Trage = [this](double X, double Z, double Weit, TFunctionRef<void(FZelle&)> Tu)
	{
		for (int32 I = FMath::FloorToInt32((X - Weit - RAND) / ZELLE); I <= FMath::FloorToInt32((X + Weit + RAND) / ZELLE); I++)
			for (int32 J = FMath::FloorToInt32((Z - Weit - RAND) / ZELLE); J <= FMath::FloorToInt32((Z + Weit + RAND) / ZELLE); J++) Tu(Zelle(I, J));
	};
	if (Stadt->TryGetObjectField(TEXT("kasten"), O))
	{
		const int32 Anzahl = static_cast<int32>(Zahl(*O, TEXT("anzahl")));
		if (const float* F = Feld<float>(Topf, Zahl(*O, TEXT("ort"), -1), Anzahl * 7)) for (int32 K = 0; K < Anzahl; K++, F += 7)
		{
			const int32 Nr = Kaesten.Add({ F[0], F[1], F[2], F[3], F[4], F[5], F[6] });
			Trage(F[0], F[1], FVector2D(F[3], F[4]).Size(), [Nr](FZelle& Z) { Z.Kaesten.Add(Nr); });
		}
	}
	if (Stadt->TryGetObjectField(TEXT("tuerme"), O))
	{
		const int32 Anzahl = static_cast<int32>(Zahl(*O, TEXT("anzahl")));
		if (const float* F = Feld<float>(Topf, Zahl(*O, TEXT("ort"), -1), Anzahl * 8)) for (int32 K = 0; K < Anzahl; K++, F += 8)
		{
			const int32 Nr = Tuerme.Add({ F[0], F[1], F[2], F[3], F[4], F[5], F[6], F[7] });
			Trage(F[0], F[1], F[2], [Nr](FZelle& Z) { Z.Tuerme.Add(Nr); });
		}
	}
	const TArray<TSharedPtr<FJsonValue>>* Liste = nullptr;
	if (Stadt->TryGetArrayField(TEXT("koerper"), Liste)) for (const TSharedPtr<FJsonValue>& W : *Liste)
	{
		const TSharedPtr<FJsonObject> E = W->AsObject();
		FKKoerper K;
		K.X = Zahl(E, TEXT("x"));
		K.Z = Zahl(E, TEXT("z"));
		K.Weite = Zahl(E, TEXT("weite"));
		K.Unten = Zahl(E, TEXT("unten"));
		K.Oben = Zahl(E, TEXT("oben"));
		K.Loch = Zahl(E, TEXT("loch"));
		const TArray<TSharedPtr<FJsonValue>>* Ringe = nullptr;
		if (E->TryGetArrayField(TEXT("ringe"), Ringe)) for (const TSharedPtr<FJsonValue>& R : *Ringe)
		{
			const TArray<TSharedPtr<FJsonValue>>& Werte = R->AsArray();
			FKRing Ring;
			if (Werte.Num()) Ring.Y = Werte[0]->AsNumber();
			for (int32 N = 1; N + 1 < Werte.Num(); N += 2) Ring.Punkte.Add(FVector2D(Werte[N]->AsNumber(), Werte[N + 1]->AsNumber()));
			K.Ringe.Add(MoveTemp(Ring));
		}
		const double X = K.X, Z = K.Z, Weite = K.Weite;
		const int32 Nr = Koerper.Add(MoveTemp(K));
		Trage(X, Z, Weite, [Nr](FZelle& Z2) { Z2.Koerper.Add(Nr); });
	}
	UE_LOG(LogKestrel, Display, TEXT("Welt: %d Kästen, %d Türme, %d Körper"), Kaesten.Num(), Tuerme.Num(), Koerper.Num());
	return true;
}

const FKestrelWelt::FZelle& FKestrelWelt::Nahe(double X, double Z) const
{
	static const FZelle Leer;
	const FZelle* Gefunden = Zellen.Find(FIntPoint(FMath::FloorToInt32(X / ZELLE), FMath::FloorToInt32(Z / ZELLE)));
	return Gefunden ? *Gefunden : Leer;
}

double FKestrelWelt::Hoehe(double X, double Z) const
{
	if (Hoehen.IsEmpty()) return 5;
	const double U = FMath::Clamp(X - X0, 0.0, NX - 1.001);
	const double V = FMath::Clamp(Z - Z0, 0.0, NZ - 1.001);
	const int32 I = static_cast<int32>(U), J = static_cast<int32>(V);
	auto H = [&](int32 A, int32 B) { return Hoehen[B * NX + A] / 100.0; };
	return FMath::Lerp(FMath::Lerp(H(I, J), H(I + 1, J), U - I), FMath::Lerp(H(I, J + 1), H(I + 1, J + 1), U - I), V - J);
}

double FKestrelWelt::Boden(double X, double Z, double Y) const
{
	const double H = Hoehe(X, Z);
	double Flaeche = H < 0 ? SCHWEBE : H;
	const FZelle& N = Nahe(X, Z);
	FUmriss U;
	for (const int32 K : N.Koerper) if (Koerper[K].Oben > Flaeche && Y >= Koerper[K].Oben - 1 && Umriss(Koerper[K], X, Z, Koerper[K].Oben, 0, U)) Flaeche = Koerper[K].Oben;
	for (const int32 K : N.Tuerme) if (Tuerme[K].Oben > Flaeche && Y >= Tuerme[K].Oben - 1 && FMath::Square(X - Tuerme[K].X) + FMath::Square(Z - Tuerme[K].Z) < FMath::Square(Tuerme[K].Spitze)) Flaeche = Tuerme[K].Oben;
	for (const int32 K : N.Kaesten) if (Kaesten[K].Oben > Flaeche && Y >= Kaesten[K].Oben - 1 && ImKasten(Kaesten[K], X, Z)) Flaeche = Kaesten[K].Oben;
	for (const FKKasten& B : Autos) if (B.Oben > Flaeche && Y >= B.Oben - 1 && ImKasten(B, X, Z)) Flaeche = B.Oben;
	return Flaeche;
}

bool FKestrelWelt::Belegt(const FVector& P) const
{
	if (P.Y < Hoehe(P.X, P.Z)) return true;
	const FZelle& N = Nahe(P.X, P.Z);
	for (const int32 K : N.Tuerme)
	{
		const FKTurm& T = Tuerme[K];
		if (P.Y >= T.Oben || P.Y <= T.Unten) continue;
		const double DX = P.X - T.X, DZ = P.Z - T.Z;
		double Radius = RadiusBei(T, P.Y);
		if (T.Seiten > 2)
		{
			const double Halb = UE_DOUBLE_PI / T.Seiten;
			Radius *= FMath::Cos(Halb) / FMath::Cos(FMath::Fmod(FMath::Atan2(DX, DZ) + UE_DOUBLE_PI * 2, Halb * 2) - Halb);
		}
		if (DX * DX + DZ * DZ < Radius * Radius) return true;
	}
	for (const int32 K : N.Kaesten) if (P.Y < Kaesten[K].Oben && P.Y > Kaesten[K].Unten && ImKasten(Kaesten[K], P.X, P.Z)) return true;
	FUmriss U;
	for (const int32 K : N.Koerper) if (P.Y < Koerper[K].Oben && P.Y > Koerper[K].Unten && Umriss(Koerper[K], P.X, P.Z, P.Y, 0, U)) return true;
	return false;
}

void FKestrelWelt::Schiebe(const FKKasten& B, FVector& Ort, FVector& Tempo, double Radius, double Gross) const
{
	const double Kopf = Ort.Y + Gross;
	if (Ort.Y >= B.Oben - 1 || Kopf <= B.Unten) return;
	const FRahmen P = ZumKasten(B, Ort.X, Ort.Z);
	const double UeberX = B.HX + Radius - FMath::Abs(P.X);
	const double UeberZ = B.HZ + Radius - FMath::Abs(P.Z);
	if (UeberX <= 0 || UeberZ <= 0) return;
	// Von unten gegen die Decke: nach unten abweisen statt zur Seite
	if (Kopf - B.Unten < (Tempo.Y > 0 ? Gross - 0.2 : FMath::Min3(Gross - 0.2, UeberX, UeberZ)))
	{
		Ort.Y = B.Unten - Gross;
		Tempo.Y = FMath::Min(Tempo.Y, 0.0);
		return;
	}
	const bool bQuer = UeberX < UeberZ;
	const double LX = bQuer ? (P.X < 0 ? -1 : 1) : 0;
	const double LZ = bQuer ? 0 : (P.Z < 0 ? -1 : 1);
	const double Weg = bQuer ? UeberX : UeberZ;
	const double NX_ = LX * P.C + LZ * P.S;
	const double NZ_ = -LX * P.S + LZ * P.C;
	Ort.X += NX_ * Weg;
	Ort.Z += NZ_ * Weg;
	Bremse(Tempo, NX_, NZ_);
}

void FKestrelWelt::Stosse(FVector& Ort, FVector& Tempo, double Radius, double Gross) const
{
	const FZelle& N = Nahe(Ort.X, Ort.Z);
	for (const int32 K : N.Tuerme)
	{
		const FKTurm& T = Tuerme[K];
		if (Ort.Y >= T.Oben - 1 || Ort.Y + Gross <= T.Unten) continue;
		const double DX = Ort.X - T.X, DZ = Ort.Z - T.Z;
		const double Abstand = FMath::Max(0.001, FMath::Sqrt(DX * DX + DZ * DZ));
		const double Mindest = FMath::Max(RadiusBei(T, Ort.Y), RadiusBei(T, Ort.Y + Gross)) + Radius;
		if (Abstand >= Mindest) continue;
		Ort.X = T.X + DX / Abstand * Mindest;
		Ort.Z = T.Z + DZ / Abstand * Mindest;
		Bremse(Tempo, DX / Abstand, DZ / Abstand);
	}
	for (const int32 K : N.Koerper)
	{
		// Auf dem kürzesten Weg hinaus, zur Seite oder nach unten
		const FKKoerper& B = Koerper[K];
		const double Kopf = Ort.Y + Gross;
		if (Ort.Y >= B.Oben - 1 || Kopf <= B.Unten) continue;
		auto Beruehrt = [&](double Y, FUmriss& Aus) { return Umriss(B, Ort.X, Ort.Z, FMath::Clamp(Y, B.Unten, B.Oben), Radius, Aus); };
		FUmriss U, V;
		const bool bFuss = Beruehrt(Ort.Y, U), bKopf = Beruehrt(Kopf, V);
		if (!bFuss && !bKopf) continue;
		if (!bFuss || (bKopf && V.D < U.D)) U = V;
		const double Weg = Radius - U.D;
		if (Kopf - B.Unten < (Tempo.Y > 0 ? Gross - 0.2 : FMath::Min(Gross - 0.2, Weg)))
		{
			Ort.Y = B.Unten - Gross;
			Tempo.Y = FMath::Min(Tempo.Y, 0.0);
			continue;
		}
		// Flache Unterseite, etwa am Kiel: ein Stück nach unten ist kürzer als weit zur Seite
		bool bRunter = false;
		for (double T = 0.3; T < FMath::Min(Weg, 2.0) && Kopf < B.Oben && !bRunter; T += 0.3)
		{
			if (Kopf - T > B.Unten && (Beruehrt(Kopf - T, V) || Beruehrt(Ort.Y - T, V))) continue;
			Ort.Y -= T;
			Tempo.Y = FMath::Min(Tempo.Y, 0.0);
			bRunter = true;
		}
		if (bRunter) continue;
		Ort.X += U.NX * Weg;
		Ort.Z += U.NZ * Weg;
		Bremse(Tempo, U.NX, U.NZ);
	}
	for (const int32 K : N.Kaesten) Schiebe(Kaesten[K], Ort, Tempo, Radius, Gross);
	for (const FKKasten& B : Autos) Schiebe(B, Ort, Tempo, Radius, Gross);
	Ort.X = FMath::Clamp(Ort.X, -GrenzeX, GrenzeX);
	Ort.Z = FMath::Clamp(Ort.Z, GrenzeWest, GrenzeZ);
	if (Ort.Y > Decke) { Ort.Y = Decke; Tempo.Y = FMath::Min(Tempo.Y, 0.0); }
}
