#include "KestrelImport.h"
#include "KestrelDaten.h"

#if WITH_EDITOR
#include "AssetRegistry/AssetRegistryModule.h"
#include "Engine/StaticMesh.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"
#include "StaticMeshResources.h"
#include "UObject/Package.h"

namespace
{
	// Der Schalter hat über die Versionen hinweg den Zugriff gewechselt, der Name der Eigenschaft blieb
	void SchalteNanite(UStaticMesh* Mesh, bool bFassade)
	{
		const FStructProperty* Was = FindFProperty<FStructProperty>(UStaticMesh::StaticClass(), TEXT("NaniteSettings"));
		const FBoolProperty* An = Was ? FindFProperty<FBoolProperty>(Was->Struct, TEXT("bEnabled")) : nullptr;
		if (An) An->SetPropertyValue_InContainer(Was->ContainerPtrToValuePtr<void>(Mesh), true);
		else UE_LOG(LogKestrel, Warning, TEXT("Nanite lässt sich nicht einschalten"));
		// Der Blick in die Fenster braucht die Richtungen aus Kestrel::Netz, sonst schätzt Nanite eigene
		const FBoolProperty* Genau = Was && bFassade ? FindFProperty<FBoolProperty>(Was->Struct, TEXT("bExplicitTangents")) : nullptr;
		if (Genau) Genau->SetPropertyValue_InContainer(Was->ContainerPtrToValuePtr<void>(Mesh), true);
	}

	bool Baue(const FString& Name, const TSharedPtr<FJsonObject>& Eintrag, const TArray<uint8>& Topf, const FString& Art)
	{
		if (Kestrel::Zahl(Eintrag, TEXT("dreiecke")) < 1) return false;
		UPackage* Paket = CreatePackage(*(TEXT("/Game/Kestrel/Stadt/") + Name));
		Paket->FullyLoad();
		UStaticMesh* Mesh = FindObject<UStaticMesh>(Paket, *Name);
		const bool bNeu = Mesh == nullptr;
		if (bNeu) Mesh = NewObject<UStaticMesh>(Paket, *Name, RF_Public | RF_Standalone);
		Mesh->SetNumSourceModels(1);
		FMeshDescription* Form = Mesh->CreateMeshDescription(0);
		if (!Form || !Kestrel::Netz(Eintrag, Topf, Art == TEXT("fassade"), *Form)) return false;
		Mesh->CommitMeshDescription(0);
		FMeshBuildSettings& Wie = Mesh->GetSourceModel(0).BuildSettings;
		Wie.bRecomputeNormals = false;
		Wie.bRecomputeTangents = false;
		Wie.bGenerateLightmapUVs = false;
		Wie.bUseFullPrecisionUVs = true;
		Wie.bRemoveDegenerates = false;
		Mesh->GetStaticMaterials().Reset();
		Mesh->GetStaticMaterials().Add(FStaticMaterial(nullptr, FName(TEXT("Stoff")), FName(TEXT("Stoff"))));
		// Durchsichtiges und die spiegelglatte Wasserfläche bleiben gewöhnliche Netze
		if (Art != TEXT("glas") && Art != TEXT("wasser")) SchalteNanite(Mesh, Art == TEXT("fassade"));
		Mesh->Build(true);
		Mesh->MarkPackageDirty();
		if (bNeu) FAssetRegistryModule::AssetCreated(Mesh);
		return true;
	}
}
#endif

int32 UKestrelImport::BaueNetze()
{
	int32 Fertig = 0;
#if WITH_EDITOR
	using namespace Kestrel;
	const TSharedPtr<FJsonObject> Stadt = LiesObjekt(TEXT("stadt.json"));
	TArray<uint8> Topf;
	if (!Stadt.IsValid() || !LiesTopf(TEXT("stadt.bin"), Topf)) return 0;
	TArray<FString> Arten;
	for (const TSharedPtr<FJsonValue>& W : Stadt->GetArrayField(TEXT("stoffe"))) Arten.Add(Wort(W->AsObject(), TEXT("art")));
	auto Alle = [&](const TArray<TSharedPtr<FJsonValue>>& Liste, const TCHAR* Kuerzel)
	{
		for (int32 I = 0; I < Liste.Num(); I++)
		{
			const TSharedPtr<FJsonObject> E = Liste[I]->AsObject();
			const int32 S = static_cast<int32>(Zahl(E, TEXT("stoff")));
			if (Baue(FString::Printf(TEXT("%s_%d"), Kuerzel, I), E, Topf, Arten.IsValidIndex(S) ? Arten[S] : FString())) Fertig++;
			if (I % 25 == 0) UE_LOG(LogKestrel, Display, TEXT("Netze: %s %d von %d"), Kuerzel, I, Liste.Num());
		}
	};
	Alle(Stadt->GetArrayField(TEXT("netze")), TEXT("N"));
	Alle(Stadt->GetObjectField(TEXT("autos"))->GetArrayField(TEXT("typen")), TEXT("A"));
	UE_LOG(LogKestrel, Display, TEXT("%d Netze gebaut"), Fertig);
#endif
	return Fertig;
}
