// KestrelStadt – stellt New York auf: Häuser, Straßen, Licht, fahrende Autos und den Ringkurs
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "KestrelWelt.h"
#include "KestrelStadt.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMesh;
class UStaticMeshComponent;
class FJsonObject;

struct FKWagen { int32 Typ = 0; double S = 0, Halb = 0; };
struct FKSpur { double X0 = 0, Lang = 0, Z = 0, Tempo = 0; int32 Weg = 1; TArray<FKWagen> Wagen; };

UCLASS()
class AKestrelStadt : public AActor
{
	GENERATED_BODY()

public:
	AKestrelStadt();
	bool Baue();
	void Fahre(double Dt, const FVector& Figur);
	int32 PruefeRing(const FVector& Figur, double Dt);   // 1 = Ring geholt, 2 = Runde fertig

	UMaterialInterface* Stoff(const TCHAR* Name);
	UMaterialInstanceDynamic* Probe(UObject* Besitzer, const TCHAR* Name);

	FKestrelWelt Welt;
	FVector Start = FVector(-209.5, 206, -118);
	TArray<FVector> Ringe;
	int32 Ring = 0;
	double Runde = 0, Bestzeit = 0;
	bool bRunde = false;
	bool bFertigeNetze = false;                          // Import gelaufen?

private:
	UStaticMesh* HoleNetz(const FString& Name, const TSharedPtr<FJsonObject>& Eintrag, const TArray<uint8>& Topf, bool bFassade);
	void MaleRinge();
	void BaueRinge();

	UPROPERTY() TArray<TObjectPtr<UObject>> Halten;
	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Flotten;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> RingTeile;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> RingFarben;
	TArray<FKSpur> Spuren;
	TArray<double> WagenHoch, WagenHalb;
};

UCLASS()
class AKestrelLicht : public AActor
{
	GENERATED_BODY()

public:
	AKestrelLicht();
	virtual void BeginPlay() override;

private:
	UPROPERTY() TObjectPtr<class UVolumetricCloudComponent> Wolken;
};
