// KestrelFlug – Fluggefühl und Bewegungen der Figur, übertragen aus beta/player.js und beta/bewegung.js.
// Rechnet in Metern mit Y nach oben, kennt weder Meshes noch Szene
#pragma once

#include "CoreMinimal.h"

class FKestrelWelt;
class FJsonObject;

struct FKEingabe { double Vor = 0, Rechts = 0, Hoch = 0; bool bSchub = false; };

struct FKWerte
{
	double Gehen = 10, Fliegen = 34, Schub = 78, Steigen = 20, Traegheit = 2.6, Landen = 16, SchubKosten = 22, Laden = 16;
	double SchussKosten = 4, SchussPause = 0.16, SchussTempo = 210, SchussLeben = 1.5, Hocke = 0.15, Start = 24, Knall = 62;
	double Ueberschall = 0, UeberschallKosten = 6, RolleZeit = 0.7, RolleStoss = 16, SchussGroesse = 1;
	void Lies(const TSharedPtr<FJsonObject>& O);
};

struct FKFeder
{
	double X = 0, V = 0;
	double Zieh(double Ziel, double Haerte, double Daempfung, double Dt);
};

enum class EKEreignis : uint8 { Start, Knall, Mach, Rakete, RaketeAus, Aufprall, Faust, Landung, Rolle, Schuss };
struct FKMeldung { EKEreignis Art; double Staerke; FVector Ort; };

class FKestrelFlug
{
public:
	static constexpr double MACH = 180;
	static double Anzeige(double Tempo);          // angezeigtes Tempo in m/s, Schallmauer bei 1235 km/h

	const FKestrelWelt* Welt = nullptr;
	FKWerte Werte;
	FString Name;
	// Was am Anzug hängt
	double Gross = 1, Buckel = 0, ArmWeit = 0, BeinWeit = 0, Stand = 1;
	bool bGleiten = false, bAnziehen = false, bSohlen = false;

	FVector Ort = FVector::ZeroVector, Tempo = FVector::ZeroVector, Beschleunigung = FVector::ZeroVector;
	double Richtung = 0, Energie = 100, Hoehe = 0, Kraft = 0, Verschmolzen = 0, FaustZeit = 0;
	bool bFliegt = false, bSchub = false, bUeberschall = false, bErschoepft = false;
	double ZielZeit = 0;                          // so lange bleibt der Arm noch oben
	int32 Schussseite = 1;
	TArray<FKMeldung> Meldungen;

	// Ergebnis für die Darstellung, lokale Drehungen
	FVector RumpfOrt = FVector::ZeroVector;
	FQuat Rumpf = FQuat::Identity, Taille = FQuat::Identity, Kopf = FQuat::Identity;
	FQuat Schulter[2], Ellbogen[2], Huefte[2], Knie[2], Fuss[2];
	double HuefteX = 0.106;                       // Abstand der Hüfte von der Mitte
	double Leise[2] = { 0, 0 };                   // so weit sind die Handdüsen aus
	FVector SchulterOrt[2] = { FVector(-0.268, 0.515, 0), FVector(0.268, 0.515, 0) };
	FVector TailleOrt = FVector(0, 0.1, 0);

	FKestrelFlug();
	double Schnelle() const { return Tempo.Size(); }
	double Lage() const { return Querlage.X; }
	void Schritt(double Dt, FKEingabe Eingabe, double Gier, double Nick);
	void Rolle(int32 Seite);
	FString Ueber();                              // Überschall an oder aus; Rückgabe: warum es nicht geht
	bool Schiesse();
	void Setze(const FVector& Wo, double Blick);

private:
	void Melde(EKEreignis Art, double Staerke = 1) { Meldungen.Add({ Art, Staerke, Ort }); }
	void Stopp();
	double Grenze() const;
	void Bewege(double Dt, const FKEingabe& E, double Gier, double Nick);
	void Beseele(double Dt, const FKEingabe& E, double Gier, double Nick);
	void SetzeGelenke(const double* J);
	void Faustschlag(double Gewicht);
	double StandHoehe() const;

	double Zeit = 0, Hocke = 0, StartZeit = 0, LandeZeit = 0, RollZeit = 0, Pause = 0;
	int32 RollSeite = 1;
	bool bKnall = false, bMach = false;
	double Drehrate = 0, Zuendung = 0, Ballen = 0, Ruhig = 0, Schrittweg = 0, Muessig = 0, InLuft = 0;
	FVector LetztesTempo = FVector::ZeroVector;
	FKFeder Neigung, Querlage, Durchhang, Gelenke[20];
	double HueftWinkel[2] = { 0, 0 }, KnieWinkel[2] = { 0, 0 }, EllbogenWinkel[2] = { 0, 0 };
};
