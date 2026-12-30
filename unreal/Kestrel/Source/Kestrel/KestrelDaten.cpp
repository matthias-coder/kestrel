#include "KestrelDaten.h"
#include "Engine/StaticMesh.h"
#include "MeshDescription.h"
#include "Misc/Compression.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "StaticMeshAttributes.h"

DEFINE_LOG_CATEGORY(LogKestrel);

namespace Kestrel
{
	FString Ordner() { return FPaths::ProjectContentDir() / TEXT("Daten"); }

	bool LiesText(const FString& Name, FString& Text)
	{
		if (FFileHelper::LoadFileToString(Text, *(Ordner() / Name))) return true;
		UE_LOG(LogKestrel, Error, TEXT("Datei fehlt: %s"), *(Ordner() / Name));
		return false;
	}

	bool LiesTopf(const FString& Name, TArray<uint8>& Topf)
	{
		TArray<uint8> Roh;
		if (!FFileHelper::LoadFileToArray(Roh, *(Ordner() / Name)) || Roh.Num() < 9 || FMemory::Memcmp(Roh.GetData(), "KST1", 4) != 0)
		{
			UE_LOG(LogKestrel, Error, TEXT("Datei fehlt oder ist beschädigt: %s"), *(Ordner() / Name));
			return false;
		}
		uint32 Lang = 0;
		FMemory::Memcpy(&Lang, Roh.GetData() + 4, 4);
		Topf.SetNumUninitialized(static_cast<int32>(Lang));
		if (FCompression::UncompressMemory(NAME_Zlib, Topf.GetData(), Topf.Num(), Roh.GetData() + 8, Roh.Num() - 8)) return true;
		UE_LOG(LogKestrel, Error, TEXT("Auspacken ging nicht: %s"), *Name);
		Topf.Reset();
		return false;
	}

	TSharedPtr<FJsonObject> LiesObjekt(const FString& Name)
	{
		FString Text;
		TSharedPtr<FJsonObject> Ergebnis;
		if (LiesText(Name, Text)) FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Ergebnis);
		return Ergebnis;
	}

	TArray<TSharedPtr<FJsonValue>> LiesListe(const FString& Name)
	{
		FString Text;
		TArray<TSharedPtr<FJsonValue>> Ergebnis;
		if (LiesText(Name, Text)) FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Ergebnis);
		return Ergebnis;
	}

	TArray<double> Zahlen(const TSharedPtr<FJsonObject>& O, const TCHAR* Was)
	{
		TArray<double> Liste;
		const TArray<TSharedPtr<FJsonValue>>* Werte = nullptr;
		if (O.IsValid() && O->TryGetArrayField(Was, Werte)) for (const TSharedPtr<FJsonValue>& W : *Werte) Liste.Add(W->AsNumber());
		return Liste;
	}

	FVector Vektor(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, const FVector& Sonst)
	{
		const TArray<double> Z = Zahlen(O, Was);
		return Z.Num() >= 3 ? FVector(Z[0], Z[1], Z[2]) : Sonst;
	}

	FLinearColor Farbe(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, const FLinearColor& Sonst)
	{
		const TArray<double> Z = Zahlen(O, Was);
		return Z.Num() >= 3 ? FLinearColor(static_cast<float>(Z[0]), static_cast<float>(Z[1]), static_cast<float>(Z[2])) : Sonst;
	}

	double Zahl(const TSharedPtr<FJsonObject>& O, const TCHAR* Was, double Sonst)
	{
		double Z = Sonst;
		return O.IsValid() && O->TryGetNumberField(Was, Z) ? Z : Sonst;
	}

	FString Wort(const TSharedPtr<FJsonObject>& O, const TCHAR* Was)
	{
		FString W;
		return O.IsValid() && O->TryGetStringField(Was, W) ? W : FString();
	}

	bool Schalter(const TSharedPtr<FJsonObject>& O, const TCHAR* Was)
	{
		bool B = false;
		return O.IsValid() && O->TryGetBoolField(Was, B) && B;
	}

	bool Netz(const TSharedPtr<FJsonObject>& E, const TArray<uint8>& Topf, bool bFassade, FMeshDescription& Ziel, const FLack* Lack)
	{
		const int32 Ecken = static_cast<int32>(Zahl(E, TEXT("ecken")));
		const int32 Dreiecke = static_cast<int32>(Zahl(E, TEXT("dreiecke")));
		const FVector Lo = Vektor(E, TEXT("lo"));
		const FVector Weite = Vektor(E, TEXT("weite"));
		const uint16* P = Feld<uint16>(Topf, Zahl(E, TEXT("ort"), -1), Ecken * 3);
		const int8* N = Feld<int8>(Topf, Zahl(E, TEXT("normalen"), -1), Ecken * 4);
		const float* U = Feld<float>(Topf, Zahl(E, TEXT("uv"), -1), Ecken * 2);
		const uint8* F = Feld<uint8>(Topf, Zahl(E, TEXT("farben"), -1), Ecken * 4);
		const uint32* I = Feld<uint32>(Topf, Zahl(E, TEXT("index"), -1), Dreiecke * 3);
		if (!P || !N || !I) return false;

		FStaticMeshAttributes Attribute(Ziel);
		const bool bLeer = Ziel.Triangles().Num() == 0;
		if (bLeer) Attribute.Register();
		TVertexAttributesRef<FVector3f> Orte = Attribute.GetVertexPositions();
		TVertexInstanceAttributesRef<FVector3f> Normalen = Attribute.GetVertexInstanceNormals();
		TVertexInstanceAttributesRef<FVector3f> Tangenten = Attribute.GetVertexInstanceTangents();
		TVertexInstanceAttributesRef<float> Seiten = Attribute.GetVertexInstanceBinormalSigns();
		TVertexInstanceAttributesRef<FVector4f> Farben = Attribute.GetVertexInstanceColors();
		TVertexInstanceAttributesRef<FVector2f> UVs = Attribute.GetVertexInstanceUVs();
		Ziel.ReserveNewVertices(Ecken);
		Ziel.ReserveNewVertexInstances(Ecken);
		Ziel.ReserveNewTriangles(Dreiecke);
		if (bLeer)
		{
			if (Lack) UVs.SetNumChannels(2);
			Attribute.GetPolygonGroupMaterialSlotNames()[Ziel.CreatePolygonGroup()] = FName(TEXT("Stoff"));
		}
		const FPolygonGroupID Gruppe(0);

		TArray<FVertexInstanceID> Punkte;
		TArray<FVector3f> Lagen;
		Punkte.Reserve(Ecken);
		Lagen.Reserve(Ecken);
		for (int32 K = 0; K < Ecken; K++)
		{
			const FVector G(Lo.X + Weite.X * P[K * 3] / 65535.0, Lo.Y + Weite.Y * P[K * 3 + 1] / 65535.0, Lo.Z + Weite.Z * P[K * 3 + 2] / 65535.0);
			const FVector3f Lage(Ort(G));
			const FVector3f Normale = FVector3f(static_cast<float>(N[K * 4]), static_cast<float>(N[K * 4 + 2]), static_cast<float>(N[K * 4 + 1])).GetSafeNormal(1e-6f, FVector3f(0, 0, 1));
			const FVector3f Tangente = FVector3f::CrossProduct(FMath::Abs(Normale.Z) > 0.9f ? FVector3f(1, 0, 0) : FVector3f(0, 0, 1), Normale).GetSafeNormal();
			const FVertexID Ecke = Ziel.CreateVertex();
			Orte[Ecke] = Lage;
			const FVertexInstanceID Punkt = Ziel.CreateVertexInstance(Ecke);
			Normalen[Punkt] = Normale;
			// Fassade: u läuft waagerecht, v nach oben, damit der Stoff schräg in die Fenster schauen kann
			const bool bSeite = bFassade && FMath::Abs(Normale.Z) < 0.5f;
			const bool bQuer = FMath::Abs(Normale.X) > 0.5f;
			Tangenten[Punkt] = bSeite ? (bQuer ? FVector3f(0, 1, 0) : FVector3f(1, 0, 0)) : Tangente;
			Seiten[Punkt] = bSeite && (bQuer ? Normale.X < 0 : Normale.Y > 0) ? -1.0f : 1.0f;
			// Bilder beginnen in Unreal oben, im Browser unten. Die Fassade zählt ihre Stockwerke von unten
			const FVector2f Blatt = !bFassade ? (U ? FVector2f(U[K * 2], 1.0f - U[K * 2 + 1]) : FVector2f(0, 0))
				: bSeite ? FVector2f(static_cast<float>((bQuer ? G.Z : G.X) + 0.5), static_cast<float>(G.Y + 0.5)) : FVector2f(static_cast<float>(G.X + 0.5), static_cast<float>(G.Z + 0.5));
			UVs.Set(Punkt, 0, Blatt);
			if (Lack)
			{
				UVs.Set(Punkt, 0, FVector2f(Lack->Metall, Lack->Rau));
				UVs.Set(Punkt, 1, FVector2f(Lack->Glanz, Lack->Leuchtet));
				Farben[Punkt] = FVector4f(Lack->Farbe.R, Lack->Farbe.G, Lack->Farbe.B, 1.0f);
			}
			else if (bFassade) Farben[Punkt] = FVector4f(FMath::Abs(Normale.X) > 0.5f ? 1.0f : 0.0f, Normale.Z > 0.5f ? 1.0f : 0.0f, FMath::Abs(Normale.Y) > 0.5f ? 1.0f : 0.0f, 1.0f);
			else if (F) Farben[Punkt] = FVector4f(FMath::Pow(F[K * 4] / 255.0f, 2.2f), FMath::Pow(F[K * 4 + 1] / 255.0f, 2.2f), FMath::Pow(F[K * 4 + 2] / 255.0f, 2.2f), 1.0f);
			else Farben[Punkt] = FVector4f(1.0f, 1.0f, 1.0f, 1.0f);
			Punkte.Add(Punkt);
			Lagen.Add(Lage);
		}
		int32 Fertig = 0;
		for (int32 K = 0; K < Dreiecke; K++)
		{
			const uint32 A = I[K * 3];
			uint32 B = I[K * 3 + 1];
			uint32 C = I[K * 3 + 2];
			if (A >= static_cast<uint32>(Ecken) || B >= static_cast<uint32>(Ecken) || C >= static_cast<uint32>(Ecken)) return false;
			const FVector3f Kreuz = FVector3f::CrossProduct(Lagen[B] - Lagen[A], Lagen[C] - Lagen[A]);
			if (Kreuz.SizeSquared() < 1e-8f) continue; // ohne Fläche
			// Vorn ist in Unreal, wo das Kreuzprodukt gegen die Normale zeigt
			if (FVector3f::DotProduct(Kreuz, Normalen[Punkte[A]] + Normalen[Punkte[B]] + Normalen[Punkte[C]]) > 0) Swap(B, C);
			const TArray<FVertexInstanceID> Dreieck = { Punkte[A], Punkte[B], Punkte[C] };
			Ziel.CreateTriangle(Gruppe, Dreieck);
			Fertig++;
		}
		return Fertig > 0;
	}

	UStaticMesh* BaueSchnell(UObject* Besitzer, const FMeshDescription& Beschreibung)
	{
		UStaticMesh* Mesh = NewObject<UStaticMesh>(Besitzer, NAME_None, RF_Transient);
		Mesh->GetStaticMaterials().Add(FStaticMaterial(nullptr, FName(TEXT("Stoff")), FName(TEXT("Stoff"))));
		UStaticMesh::FBuildMeshDescriptionsParams Wie;
		Wie.bFastBuild = true;
		Wie.bBuildSimpleCollision = false;
		Wie.bMarkPackageDirty = false;
		Wie.bCommitMeshDescription = false;
		Mesh->BuildFromMeshDescriptions({ &Beschreibung }, Wie);
		return Mesh;
	}
}
