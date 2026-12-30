// KestrelModus – verbindet Figur und Anzeige
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "KestrelModus.generated.h"

UCLASS()
class AKestrelModus : public AGameModeBase
{
	GENERATED_BODY()

public:
	AKestrelModus();
};

UCLASS()
class AKestrelAnzeige : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;

private:
	void Schreibe(const FString& Text, double X, double Y, double Gross, const FLinearColor& Farbe, bool bMitte = false);
	void Balken(double X, double Y, double Breit, double Hoch, double Anteil, const FLinearColor& Farbe);
	double M = 1; // Maßstab, 1 = 1080 Zeilen
};
