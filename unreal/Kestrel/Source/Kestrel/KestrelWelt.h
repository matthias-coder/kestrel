// KestrelWelt – Boden, Dächer und Wände, genau wie in beta/world.js. Bewusst ohne Unreals Physik, damit sich das Fliegen gleich anfühlt
#pragma once

#include "CoreMinimal.h"

class FJsonObject;

struct FKKasten { double X = 0, Z = 0, Winkel = 0, HX = 0, HZ = 0, Unten = 0, Oben = 0; };
struct FKTurm { double X = 0, Z = 0, Radius = 0, Fuss = 0, Spitze = 0, Unten = 0, Oben = 0, Seiten = 0; };
struct FKRing { double Y = 0; TArray<FVector2D> Punkte; };
struct FKKoerper { double X = 0, Z = 0, Weite = 0, Unten = 0, Oben = 0, Loch = 0; TArray<FKRing> Ringe; };

class FKestrelWelt
{
public:
	bool Lade(const TSharedPtr<FJsonObject>& Stadt, const TArray<uint8>& Topf);

	double Hoehe(double X, double Z) const;                 // nur Gelände, unter 0 ist Wasser
	bool Wasser(double X, double Z) const { return Hoehe(X, Z) < 0; }
	double Boden(double X, double Z, double Y) const;       // Fläche unter der Figur, Dächer eingeschlossen
	bool Belegt(const FVector& P) const;                    // steckt der Punkt in etwas Festem?
	void Stosse(FVector& Ort, FVector& Tempo, double Radius, double Gross) const;

	TArray<FKKasten> Autos;                                 // fahrende Autos nahe der Figur
	double GrenzeX = 930, GrenzeZ = 680, GrenzeWest = -900, Decke = 330;

private:
	struct FZelle { TArray<int32> Kaesten, Tuerme, Koerper; };
	const FZelle& Nahe(double X, double Z) const;
	FZelle& Zelle(int32 I, int32 J) { return Zellen.FindOrAdd(FIntPoint(I, J)); }
	void Schiebe(const FKKasten& B, FVector& Ort, FVector& Tempo, double Radius, double Gross) const;

	TArray<FKKasten> Kaesten;
	TArray<FKTurm> Tuerme;
	TArray<FKKoerper> Koerper;
	TMap<FIntPoint, FZelle> Zellen;
	TArray<int16> Hoehen;
	int32 NX = 0, NZ = 0;
	double X0 = 0, Z0 = 0;
};
