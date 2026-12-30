#include "KestrelStadt.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "KestrelDaten.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"

namespace
{
	constexpr double STRASSE = 5.16;      // Höhe der Fahrbahn
	constexpr double RING_WEITE = 7;

	// Welcher Grundstoff zu welcher Art aus dem Browser-Spiel gehört
	const TCHAR* Grundstoff(const FString& Art, bool bDoppelt, bool bBild)
	{
		if (Art == TEXT("fassade")) return TEXT("M_Fassade");
		if (Art == TEXT("glashaus") || Art == TEXT("steinhaus")) return TEXT("M_Etagen");
		if (Art == TEXT("schirm")) return TEXT("M_Schirm");
		if (Art == TEXT("leuchten")) return TEXT("M_Leuchten");
		if (Art == TEXT("glas")) return TEXT("M_Glas");
		if (Art == TEXT("wasser")) return TEXT("M_Wasser");
		if (bBild) return TEXT("M_Bild");
		if (Art == TEXT("laub") || Art == TEXT("gras")) return TEXT("M_Laub");
		return bDoppelt ? TEXT("M_SteinDoppelt") : TEXT("M_Stein");
	}
}

// ---------- Stadt ----------

AKestrelStadt::AKestrelStadt()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Wurzel"));
	RootComponent->SetMobility(EComponentMobility::Static);
}

UMaterialInterface* AKestrelStadt::Stoff(const TCHAR* Name)
{
	if (UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/Kestrel/Stoffe/%s.%s"), Name, Name), nullptr, LOAD_NoWarn | LOAD_Quiet)) return M;
	return LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
}

UMaterialInstanceDynamic* AKestrelStadt::Probe(UObject* Besitzer, const TCHAR* Name)
{
	UMaterialInstanceDynamic* M = UMaterialInstanceDynamic::Create(Stoff(Name), Besitzer);
	Halten.Add(M);
	return M;
}

UStaticMesh* AKestrelStadt::HoleNetz(const FString& Name, const TSharedPtr<FJsonObject>& Eintrag, const TArray<uint8>& Topf, bool bFassade)
{
	UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Kestrel/Stadt/%s.%s"), *Name, *Name), nullptr, LOAD_NoWarn | LOAD_Quiet);
	if (Mesh) bFertigeNetze = true;
	else
	{
		FMeshDescription Beschreibung;
		if (!Kestrel::Netz(Eintrag, Topf, bFassade, Beschreibung)) return nullptr;
		Mesh = Kestrel::BaueSchnell(this, Beschreibung);
	}
	Halten.Add(Mesh);
	return Mesh;
}

bool AKestrelStadt::Baue()
{
	using namespace Kestrel;
	const double Beginn = FPlatformTime::Seconds();
	const TSharedPtr<FJsonObject> Stadt = LiesObjekt(TEXT("stadt.json"));
	TArray<uint8> Topf;
	if (!Stadt.IsValid() || !LiesTopf(TEXT("stadt.bin"), Topf) || !Welt.Lade(Stadt, Topf)) return false;

	// Stoffe
	TMap<FString, UTexture2D*> Bilder;
	auto Bild = [&](const FString& Name) -> UTexture2D*
	{
		if (Name.IsEmpty()) return nullptr;
		if (UTexture2D** Schon = Bilder.Find(Name)) return *Schon;
		UTexture2D* T = LoadObject<UTexture2D>(nullptr, *FString::Printf(TEXT("/Game/Kestrel/Bilder/%s.%s"), *Name, *Name), nullptr, LOAD_NoWarn | LOAD_Quiet);
		if (!T) T = FImageUtils::ImportFileAsTexture2D(Ordner() / Name + TEXT(".png"));
		if (T) Halten.Add(T);
		Bilder.Add(Name, T);
		return T;
	};
	TArray<UMaterialInstanceDynamic*> Stoffe;
	TArray<FString> Arten;
	for (const TSharedPtr<FJsonValue>& W : Stadt->GetArrayField(TEXT("stoffe")))
	{
		const TSharedPtr<FJsonObject> S = W->AsObject();
		const FString Art = Wort(S, TEXT("art"));
		UTexture2D* Karte = Bild(Wort(S, TEXT("bild")));
		UTexture2D* Leuchtkarte = Bild(Wort(S, TEXT("leuchtbild")));
		UMaterialInstanceDynamic* M = Probe(this, Grundstoff(Art, Schalter(S, TEXT("doppelt")), Karte != nullptr));
		const FLinearColor F = Farbe(S, TEXT("farbe"));
		M->SetVectorParameterValue(TEXT("Farbe"), F);
		M->SetVectorParameterValue(TEXT("Color"), F); // nur der Notstoff kennt das
		M->SetVectorParameterValue(TEXT("Leuchten"), Farbe(S, TEXT("leuchten"), FLinearColor::Black));
		M->SetScalarParameterValue(TEXT("Metall"), static_cast<float>(Zahl(S, TEXT("metall"))));
		M->SetScalarParameterValue(TEXT("Rau"), static_cast<float>(Zahl(S, TEXT("rau"), 1)));
		M->SetScalarParameterValue(TEXT("Deckkraft"), static_cast<float>(Zahl(S, TEXT("deckkraft"), 1)));
		if (Karte) M->SetTextureParameterValue(TEXT("Bild"), Karte);
		if (Leuchtkarte) M->SetTextureParameterValue(TEXT("Leuchtbild"), Leuchtkarte);
		Stoffe.Add(M);
		Arten.Add(Art);
	}

	// Netze
	auto Richte = [&](UStaticMeshComponent* K, UStaticMesh* Mesh, UMaterialInterface* M)
	{
		K->SetMobility(EComponentMobility::Static);
		K->SetupAttachment(RootComponent);
		K->SetStaticMesh(Mesh);
		K->SetMaterial(0, M);
		K->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		K->SetCanEverAffectNavigation(false);
	};
	int32 Nr = 0, Fehlt = 0;
	for (const TSharedPtr<FJsonValue>& W : Stadt->GetArrayField(TEXT("netze")))
	{
		const TSharedPtr<FJsonObject> E = W->AsObject();
		const FString Name = FString::Printf(TEXT("N_%d"), Nr++);
		const int32 S = static_cast<int32>(Zahl(E, TEXT("stoff")));
		if (!Stoffe.IsValidIndex(S)) continue;
		const FString& Art = Arten[S];
		UStaticMesh* Mesh = HoleNetz(Name, E, Topf, Art == TEXT("fassade"));
		if (!Mesh) { Fehlt++; continue; }
		const int32 Anzahl = static_cast<int32>(Zahl(E, TEXT("anzahl")));
		if (Anzahl == 0)
		{
			UStaticMeshComponent* K = NewObject<UStaticMeshComponent>(this);
			Richte(K, Mesh, Stoffe[S]);
			K->RegisterComponent();
			continue;
		}
		const float* L = Feld<float>(Topf, Zahl(E, TEXT("lagen"), -1), Anzahl * 10);
		const float* Z = Feld<float>(Topf, Zahl(E, TEXT("zusatz"), -1), Anzahl * 6);
		if (!L || !Z) { Fehlt++; continue; }
		// Nanite sortiert selbst aus, sonst hilft der Baum der alten Instanzen
		UInstancedStaticMeshComponent* K = Mesh->HasValidNaniteData() ? NewObject<UInstancedStaticMeshComponent>(this) : NewObject<UHierarchicalInstancedStaticMeshComponent>(this);
		Richte(K, Mesh, Stoffe[S]);
		K->SetNumCustomDataFloats(9);
		if (Art == TEXT("gras")) K->SetCullDistances(0, 15000);
		K->RegisterComponent();
		TArray<FTransform> Lagen;
		Lagen.Reserve(Anzahl);
		for (int32 I = 0; I < Anzahl; I++)
		{
			const float* P = L + I * 10;
			Lagen.Add(FTransform(Drehung(FQuat(P[3], P[4], P[5], P[6])).GetNormalized(), Ort(FVector(P[0], P[1], P[2])), FVector(P[7], P[9], P[8])));
		}
		K->AddInstances(Lagen, false);
		for (int32 I = 0; I < Anzahl; I++)
		{
			const float* P = L + I * 10;
			const float* Q = Z + I * 6;
			const float Werte[9] = { Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], FMath::Abs(P[7]), FMath::Abs(P[8]), FMath::Abs(P[9]) };
			K->SetCustomData(I, TArrayView<const float>(Werte, 9), false);
		}
		K->MarkRenderStateDirty();
	}

	// Verkehr
	const TSharedPtr<FJsonObject> Autos = Stadt->GetObjectField(TEXT("autos"));
	int32 Typ = 0;
	for (const TSharedPtr<FJsonValue>& W : Autos->GetArrayField(TEXT("typen")))
	{
		const TSharedPtr<FJsonObject> E = W->AsObject();
		UStaticMesh* Mesh = HoleNetz(FString::Printf(TEXT("A_%d"), Typ++), E, Topf, false);
		const int32 S = static_cast<int32>(Zahl(E, TEXT("stoff")));
		UInstancedStaticMeshComponent* K = NewObject<UInstancedStaticMeshComponent>(this);
		Richte(K, Mesh, Stoffe.IsValidIndex(S) ? Stoffe[S] : nullptr);
		K->SetMobility(EComponentMobility::Movable);
		K->RegisterComponent();
		Flotten.Add(K);
		WagenHoch.Add(Vektor(E, TEXT("lo")).Y + Vektor(E, TEXT("weite")).Y);
		WagenHalb.Add(Vektor(E, TEXT("weite")).Z / 2);
	}
	for (const TSharedPtr<FJsonValue>& W : Autos->GetArrayField(TEXT("spuren")))
	{
		const TSharedPtr<FJsonObject> E = W->AsObject();
		FKSpur Spur;
		Spur.X0 = Zahl(E, TEXT("x0"));
		Spur.Lang = Zahl(E, TEXT("lang"), 1);
		Spur.Z = Zahl(E, TEXT("z"));
		Spur.Weg = Zahl(E, TEXT("weg")) < 0 ? -1 : 1;
		Spur.Tempo = Zahl(E, TEXT("tempo"));
		for (const TSharedPtr<FJsonValue>& A : E->GetArrayField(TEXT("autos")))
		{
			const TArray<TSharedPtr<FJsonValue>>& D = A->AsArray();
			if (D.Num() < 3 || !Flotten.IsValidIndex(static_cast<int32>(D[0]->AsNumber()))) continue;
			FKWagen Wagen;
			Wagen.Typ = static_cast<int32>(D[0]->AsNumber());
			Wagen.S = D[1]->AsNumber();
			Wagen.Halb = D[2]->AsNumber();
			Spur.Wagen.Add(Wagen);
			Flotten[Wagen.Typ]->AddInstance(FTransform::Identity);
		}
		Spuren.Add(MoveTemp(Spur));
	}

	// Startplatz auf dem Turmdeck
	if (const TSharedPtr<FJsonObject>* O = nullptr; Stadt->TryGetObjectField(TEXT("start"), O))
	{
		Start.X = Zahl(*O, TEXT("x"));
		Start.Z = Zahl(*O, TEXT("z"));
		Start.Y = Welt.Boden(Start.X, Start.Z, 210);
	}
	for (const TSharedPtr<FJsonValue>& W : Stadt->GetArrayField(TEXT("ringe")))
	{
		const TArray<TSharedPtr<FJsonValue>>& P = W->AsArray();
		if (P.Num() >= 3) Ringe.Add(FVector(P[0]->AsNumber(), P[1]->AsNumber(), P[2]->AsNumber()));
	}
	BaueRinge();
	UE_LOG(LogKestrel, Display, TEXT("Stadt steht: %d Netze, %d fehlen, %.1f s, %s"), Nr, Fehlt, FPlatformTime::Seconds() - Beginn, bFertigeNetze ? TEXT("fertige Netze") : TEXT("ohne Import"));
	return true;
}

void AKestrelStadt::Fahre(double Dt, const FVector& Figur)
{
	Welt.Autos.Reset();
	TArray<TArray<FTransform>> Lagen;
	Lagen.SetNum(Flotten.Num());
	for (FKSpur& Spur : Spuren)
	{
		const FQuat Dreh = Kestrel::Drehung(FQuat(FVector(0, 1, 0), Spur.Weg > 0 ? 0 : UE_DOUBLE_PI));
		for (FKWagen& W : Spur.Wagen)
		{
			W.S = FMath::Fmod(W.S + Spur.Tempo * Dt, Spur.Lang);
			const double X = Spur.Weg > 0 ? Spur.X0 + W.S : Spur.X0 + Spur.Lang - W.S;
			Lagen[W.Typ].Add(FTransform(Dreh, Kestrel::Ort(FVector(X, STRASSE, Spur.Z))));
			if (FMath::Abs(X - Figur.X) < 24 && FMath::Abs(Spur.Z - Figur.Z) < 24)
				Welt.Autos.Add({ X, Spur.Z, 0, W.Halb, WagenHalb[W.Typ], STRASSE, STRASSE + WagenHoch[W.Typ] });
		}
	}
	for (int32 I = 0; I < Flotten.Num(); I++) if (Lagen[I].Num()) Flotten[I]->BatchUpdateInstancesTransforms(0, Lagen[I], true, true, true);
}

// ---------- Ringkurs ----------

void AKestrelStadt::BaueRinge()
{
	constexpr int32 RUND = 64, DICK = 12;
	FMeshDescription B;
	FStaticMeshAttributes A(B);
	A.Register();
	A.GetPolygonGroupMaterialSlotNames()[B.CreatePolygonGroup()] = FName(TEXT("Stoff"));
	TArray<FVertexInstanceID> P;
	for (int32 I = 0; I < RUND; I++) for (int32 J = 0; J < DICK; J++)
	{
		const double U = I * UE_DOUBLE_TWO_PI / RUND, V = J * UE_DOUBLE_TWO_PI / DICK;
		const FVector N(0, FMath::Cos(U) * FMath::Cos(V), FMath::Sin(U) * FMath::Cos(V));
		const FVector Normale = N + FVector(FMath::Sin(V), 0, 0);
		const FVertexID E = B.CreateVertex();
		A.GetVertexPositions()[E] = FVector3f(FVector(0, FMath::Cos(U), FMath::Sin(U)) * RING_WEITE * 100 + Normale * 45);
		const FVertexInstanceID Punkt = B.CreateVertexInstance(E);
		A.GetVertexInstanceNormals()[Punkt] = FVector3f(Normale);
		A.GetVertexInstanceTangents()[Punkt] = FVector3f(FVector(0, -FMath::Sin(U), FMath::Cos(U)));
		A.GetVertexInstanceBinormalSigns()[Punkt] = 1.0f;
		A.GetVertexInstanceColors()[Punkt] = FVector4f(1.0f, 1.0f, 1.0f, 1.0f);
		P.Add(Punkt);
	}
	for (int32 I = 0; I < RUND; I++) for (int32 J = 0; J < DICK; J++)
	{
		const int32 I2 = (I + 1) % RUND, J2 = (J + 1) % DICK;
		const FVertexInstanceID Q[4] = { P[I * DICK + J], P[I2 * DICK + J], P[I2 * DICK + J2], P[I * DICK + J2] };
		// Umlaufsinn wie in Kestrel::Netz: vorn zeigt das Kreuzprodukt gegen die Normale
		const FVector3f Kreuz = FVector3f::CrossProduct(A.GetVertexPositions()[B.GetVertexInstanceVertex(Q[1])] - A.GetVertexPositions()[B.GetVertexInstanceVertex(Q[0])], A.GetVertexPositions()[B.GetVertexInstanceVertex(Q[2])] - A.GetVertexPositions()[B.GetVertexInstanceVertex(Q[0])]);
		const bool bDrehe = FVector3f::DotProduct(Kreuz, A.GetVertexInstanceNormals()[Q[0]]) > 0;
		const TArray<FVertexInstanceID> D1 = { Q[0], bDrehe ? Q[2] : Q[1], bDrehe ? Q[1] : Q[2] };
		const TArray<FVertexInstanceID> D2 = { Q[0], bDrehe ? Q[3] : Q[2], bDrehe ? Q[2] : Q[3] };
		B.CreateTriangle(FPolygonGroupID(0), D1);
		B.CreateTriangle(FPolygonGroupID(0), D2);
	}
	UStaticMesh* Mesh = Kestrel::BaueSchnell(this, B);
	Halten.Add(Mesh);
	for (int32 I = 0; I < Ringe.Num(); I++)
	{
		UStaticMeshComponent* K = NewObject<UStaticMeshComponent>(this);
		K->SetMobility(EComponentMobility::Movable);
		K->SetupAttachment(RootComponent);
		K->SetStaticMesh(Mesh);
		K->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		K->SetCastShadow(false);
		UMaterialInstanceDynamic* M = Probe(K, TEXT("M_Leuchten"));
		K->SetMaterial(0, M);
		// Jeder Ring blickt zum nächsten, so ergibt sich eine Flugbahn
		const FVector Weg = Ringe[(I + 1) % Ringe.Num()] - Ringe[I];
		K->SetWorldLocationAndRotation(Kestrel::Ort(Ringe[I]), FRotator(0, FMath::RadiansToDegrees(FMath::Atan2(Weg.Z, Weg.X)), 0));
		K->RegisterComponent();
		RingTeile.Add(K);
		RingFarben.Add(M);
	}
	MaleRinge();
}

void AKestrelStadt::MaleRinge()
{
	for (int32 I = 0; I < RingFarben.Num(); I++)
	{
		const FLinearColor F = I == Ring ? FLinearColor(0.08f, 0.45f, 1.0f) : FLinearColor(0.25f, 0.25f, 0.28f);
		RingFarben[I]->SetVectorParameterValue(TEXT("Farbe"), F);
		RingFarben[I]->SetVectorParameterValue(TEXT("Color"), F);
		RingTeile[I]->SetVisibility(I >= Ring);
	}
}

int32 AKestrelStadt::PruefeRing(const FVector& Figur, double Dt)
{
	if (bRunde) Runde += Dt;
	if (!Ringe.IsValidIndex(Ring) || FVector::Dist(Figur, Ringe[Ring]) > RING_WEITE) return 0;
	if (Ring == 0) { bRunde = true; Runde = 0; }
	const bool bLetzter = ++Ring == Ringe.Num();
	if (bLetzter)
	{
		if (Bestzeit == 0 || Runde < Bestzeit) Bestzeit = Runde;
		bRunde = false;
		Ring = 0;
	}
	MaleRinge();
	return bLetzter ? 2 : 1;
}

// ---------- Licht ----------

AKestrelLicht::AKestrelLicht()
{
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Wurzel"));

	UDirectionalLightComponent* Sonne = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sonne"));
	Sonne->SetupAttachment(RootComponent);
	Sonne->SetMobility(EComponentMobility::Movable);
	// Gleicher Sonnenstand wie im Browser
	Sonne->SetRelativeRotation((-Kestrel::Richtung(FVector(80, 75, 5))).Rotation());
	Sonne->Intensity = 9.0f;
	Sonne->LightColor = FColor(255, 238, 220);
	Sonne->bAtmosphereSunLight = true;
	Sonne->LightSourceAngle = 0.7f;
	Sonne->DynamicShadowDistanceMovableLight = 60000.0f;

	USkyAtmosphereComponent* Luft = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Luft"));
	Luft->SetupAttachment(RootComponent);

	USkyLightComponent* Himmel = CreateDefaultSubobject<USkyLightComponent>(TEXT("Himmel"));
	Himmel->SetupAttachment(RootComponent);
	Himmel->SetMobility(EComponentMobility::Movable);
	Himmel->bRealTimeCapture = true;

	UExponentialHeightFogComponent* Dunst = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Dunst"));
	Dunst->SetupAttachment(RootComponent);
	Dunst->FogDensity = 0.008f;
	Dunst->FogHeightFalloff = 0.08f;

	Wolken = CreateDefaultSubobject<UVolumetricCloudComponent>(TEXT("Wolken"));
	Wolken->SetupAttachment(RootComponent);

	UPostProcessComponent* Bild = CreateDefaultSubobject<UPostProcessComponent>(TEXT("Bild"));
	Bild->SetupAttachment(RootComponent);
	Bild->bUnbound = true;
	FPostProcessSettings& B = Bild->Settings;
	B.bOverride_AutoExposureMinBrightness = B.bOverride_AutoExposureMaxBrightness = true;
	B.AutoExposureMinBrightness = 0.5f;
	B.AutoExposureMaxBrightness = 6.0f;
	B.bOverride_BloomIntensity = true;
	B.BloomIntensity = 0.55f;
	B.bOverride_MotionBlurAmount = true;
	B.MotionBlurAmount = 0.35f;
	B.bOverride_VignetteIntensity = true;
	B.VignetteIntensity = 0.25f;
}

void AKestrelLicht::BeginPlay()
{
	Super::BeginPlay();
	if (UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst.m_SimpleVolumetricCloud_Inst"), nullptr, LOAD_NoWarn | LOAD_Quiet)) Wolken->SetMaterial(M);
}
