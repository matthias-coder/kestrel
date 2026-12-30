// KestrelFigur – der Anzug: Tasten und Maus, Aussehen, Düsen, Schüsse und Kamera
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "KestrelFlug.h"
#include "KestrelFigur.generated.h"

class AKestrelStadt;
class FJsonObject;
class UCameraComponent;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UStaticMesh;
class UStaticMeshComponent;

USTRUCT()
struct FKAnzugNetze
{
	GENERATED_BODY()
	UPROPERTY() TArray<TObjectPtr<UStaticMesh>> Netze; // je Gelenk eins, leer erlaubt
};

struct FKDuese { int32 Gelenk = 0; FVector Ort = FVector::ZeroVector; double Radius = 0.04; int32 Hand = -1; };
struct FKSchuss { FVector Ort = FVector::ZeroVector, Tempo = FVector::ZeroVector; double Leben = 0; };

UCLASS()
class AKestrelFigur : public APawn
{
	GENERATED_BODY()

public:
	AKestrelFigur();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;

	FKestrelFlug Flug;
	UPROPERTY() TObjectPtr<AKestrelStadt> Stadt;
	bool bBereit = false;
	FString AnzugName, AnzugNotiz, Hinweis;
	double HinweisZeit = 0, NameZeit = 0;
	FLinearColor Glut = FLinearColor(0.2f, 0.7f, 1.0f);
	bool bHilfe = true;

	void Sage(const FString& Text, double Sekunden = 2.5) { Hinweis = Text; HinweisZeit = Sekunden; }

private:
	static constexpr int32 GELENKE = 14;
	void Anziehe(int32 Nummer);
	void Lese(double Dt, FKEingabe& E);
	void Zeige(double Dt);
	void Kamera(double Dt);
	void Schuesse(double Dt);
	bool Platz(const FVector& P) const;
	double Frei(const FVector& Dreh, const FVector& Weg, double Will) const;

	UPROPERTY() TObjectPtr<USceneComponent> Wurzel;
	UPROPERTY() TObjectPtr<UCameraComponent> Auge;
	UPROPERTY() TObjectPtr<UPointLightComponent> Schein;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Teile;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Flammen;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Kugeln;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> FlammenStoffe;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> KugelStoff;
	UPROPERTY() TMap<int32, FKAnzugNetze> Schrank;
	TArray<TSharedPtr<FJsonObject>> Anzuege;
	TArray<FKDuese> Duesen;
	TArray<FKSchuss> Schuss;
	FVector GelenkOrt[GELENKE], GelenkMass[GELENKE];
	int32 Anzug = 0;

	double Gier = 0, Nick = 0;
	double Abstand = 6, DrehHoehe = 2.5, Wackeln = 0, Stoss = 0, Sicht = 65, Uhr = 0, EscZeit = 0;
	FVector Nachlauf = FVector::ZeroVector;
};
