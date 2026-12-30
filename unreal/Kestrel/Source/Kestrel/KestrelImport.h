// KestrelImport – macht aus den Spieldaten fertige Netze für den Editor (Nanite, Abstandsfelder). Aufgerufen von Content/Python/einrichten.py
#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "KestrelImport.generated.h"

UCLASS()
class UKestrelImport : public UBlueprintFunctionLibrary
{
	GENERATED_BODY()

public:
	// Rückgabe: Anzahl gebauter Netze
	UFUNCTION(BlueprintCallable, Category = "Kestrel")
	static int32 BaueNetze();
};
