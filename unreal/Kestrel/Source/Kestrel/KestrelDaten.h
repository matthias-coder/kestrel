// KestrelDaten – liest, was unreal/Werkzeug/export.mjs aus dem Browser-Spiel geschrieben hat
#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

class UStaticMesh;
struct FMeshDescription;

DECLARE_LOG_CATEGORY_EXTERN(LogKestrel, Log, All);

namespace Kestrel
{
	// Gerechnet wird überall wie im Browser: Meter, Y nach oben, Blick nach -Z. Erst beim Zeichnen wird getauscht:
	// Unreal hat Zentimeter und Z nach oben. Das Vertauschen von Y und Z dreht zugleich die Händigkeit richtig herum
	inline FVector Ort(const FVector& P) { return FVector(P.X, P.Z, P.Y) * 100.0; }
	inline FVector Richtung(const FVector& P) { return FVector(P.X, P.Z, P.Y); }
	inline FQuat Drehung(const FQuat& Q) { return FQuat(-Q.X, -Q.Z, -Q.Y, Q.W); }

	inline double Glatt(double X, double A, double B) { const double T = FMath::Clamp((X - A) / (B - A), 0.0, 1.0); return T * T * (3 - 2 * T); }
	inline double Dampf(double X, double Ziel, double Rate, double Dt) { return FMath::Lerp(X, Ziel, 1 - FMath::Exp(-Rate * Dt)); }

	FString Ordner();
	bool LiesText(const FString& Name, FString& Text);
	bool LiesTopf(const FString& Name, TArray<uint8>& Topf);
	TSharedPtr<FJsonObject> LiesObjekt(const FString& Name);
	TArray<TSharedPtr<FJsonValue>> LiesListe(const FString& Name);

	TArray<double> Zahlen(const TSharedPtr<FJsonObject>& O, const TCHAR* Was);
	FVector Vektor(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, const FVector& Sonst = FVector::ZeroVector);
	FLinearColor Farbe(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, const FLinearColor& Sonst = FLinearColor::White);
	double Zahl(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, double Sonst = 0);
	FString Wort(const TSharedPtr<FJsonObject>& O, const TCHAR* Was);
	bool Schalter(const TSharedPtr<FJsonObject>& O, const TCHAR* Was);

	// Anzug: Farbe und Werte stehen in den Ecken, so braucht ein ganzer Anzug nur einen Stoff
	struct FLack { FLinearColor Farbe; float Metall, Rau, Glanz, Leuchtet; };

	// Netz aus dem Topf, hängt sich an das Ziel an. Fassade: Die Eckenfarbe sagt dem Stoff, zu welcher Seite des Quaders die Fläche gehört
	bool Netz(const TSharedPtr<FJsonObject>& Eintrag, const TArray<uint8>& Topf, bool bFassade, FMeshDescription& Ziel, const FLack* Lack = nullptr);
	UStaticMesh* BaueSchnell(UObject* Besitzer, const FMeshDescription& Beschreibung);

	// Zahlen aus dem Topf, mit Prüfung der Länge
	template <typename T> const T* Feld(const TArray<uint8>& Topf, double Ab, int64 Anzahl)
	{
		const int64 Start = static_cast<int64>(Ab);
		return Start >= 0 && Anzahl > 0 && Start + Anzahl * static_cast<int64>(sizeof(T)) <= Topf.Num() ? reinterpret_cast<const T*>(Topf.GetData() + Start) : nullptr;
	}
}
