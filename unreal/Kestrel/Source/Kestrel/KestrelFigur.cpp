#include "KestrelFigur.h"
#include "Camera/CameraComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "KestrelDaten.h"
#include "KestrelStadt.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "MeshDescription.h"

using Kestrel::Dampf;
using Kestrel::Glatt;

namespace
{
	enum { RUMPF, TAILLE, KOPF, MASKE, SCHULTER, ELLBOGEN = 6, HUEFTE = 8, KNIE = 10, FUSS = 12 };
	const TCHAR* NAMEN[] = { TEXT("rumpf"), TEXT("taille"), TEXT("kopf"), TEXT("maske"), TEXT("schulter0"), TEXT("schulter1"), TEXT("ellbogen0"), TEXT("ellbogen1"),
		TEXT("huefte0"), TEXT("huefte1"), TEXT("knie0"), TEXT("knie1"), TEXT("fuss0"), TEXT("fuss1") };
	constexpr int32 ELTERN[] = { -1, RUMPF, TAILLE, KOPF, TAILLE, TAILLE, SCHULTER, SCHULTER + 1, RUMPF, RUMPF, HUEFTE, HUEFTE + 1, KNIE, KNIE + 1 };
	int32 Nummer(const FString& Name)
	{
		for (int32 I = 0; I < UE_ARRAY_COUNT(NAMEN); I++) if (Name == NAMEN[I]) return I;
		return RUMPF;
	}
	constexpr double LINSE = 0.32;
	FVector Blickrichtung(double Gier, double Nick) { return FVector(-FMath::Sin(Gier) * FMath::Cos(Nick), FMath::Sin(Nick), -FMath::Cos(Gier) * FMath::Cos(Nick)); }
}

AKestrelFigur::AKestrelFigur()
{
	PrimaryActorTick.bCanEverTick = true;
	Wurzel = CreateDefaultSubobject<USceneComponent>(TEXT("Wurzel"));
	RootComponent = Wurzel;
	for (int32 I = 0; I < GELENKE; I++)
	{
		UStaticMeshComponent* T = CreateDefaultSubobject<UStaticMeshComponent>(FName(NAMEN[I]));
		T->SetupAttachment(I ? static_cast<USceneComponent*>(Teile[ELTERN[I]].Get()) : Wurzel.Get());
		T->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Teile.Add(T);
		GelenkOrt[I] = FVector::ZeroVector;
		GelenkMass[I] = FVector::OneVector;
	}
	Auge = CreateDefaultSubobject<UCameraComponent>(TEXT("Auge"));
	Auge->SetupAttachment(Wurzel);
	Auge->SetUsingAbsoluteLocation(true);
	Auge->SetUsingAbsoluteRotation(true);
	Schein = CreateDefaultSubobject<UPointLightComponent>(TEXT("Schein"));
	Schein->SetupAttachment(Teile[RUMPF]);
	Schein->SetAttenuationRadius(900.0f);
	Schein->SetCastShadows(false);
	Schein->SetIntensity(0.0f);
}

void AKestrelFigur::BeginPlay()
{
	Super::BeginPlay();
	UWorld* World = GetWorld();
	World->SpawnActor<AKestrelLicht>();
	Stadt = World->SpawnActor<AKestrelStadt>();
	bBereit = Stadt && Stadt->Baue();
	for (const TSharedPtr<FJsonValue>& W : Kestrel::LiesListe(TEXT("anzuege.json"))) Anzuege.Add(W->AsObject());
	if (!bBereit || Anzuege.IsEmpty())
	{
		bBereit = false;
		Sage(TEXT("Die Spieldaten fehlen. Bitte das ZIP noch einmal komplett entpacken."), 1e9);
		return;
	}

	UStaticMesh* Kegel = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cone.Cone"));
	UStaticMesh* Kugel = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	auto Neu = [&](UStaticMesh* Mesh, UMaterialInterface* M)
	{
		UStaticMeshComponent* K = NewObject<UStaticMeshComponent>(this);
		K->SetupAttachment(Wurzel);
		K->SetStaticMesh(Mesh);
		K->SetMaterial(0, M);
		K->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		K->SetCastShadow(false);
		K->SetVisibility(false);
		K->RegisterComponent();
		return K;
	};
	for (int32 I = 0; I < 16; I++)
	{
		UMaterialInstanceDynamic* M = Stadt->Probe(this, TEXT("M_Flamme"));
		FlammenStoffe.Add(M);
		Flammen.Add(Neu(Kegel, M));
	}
	KugelStoff = Stadt->Probe(this, TEXT("M_Leuchten"));
	for (int32 I = 0; I < 40; I++)
	{
		UStaticMeshComponent* K = Neu(Kugel, KugelStoff);
		K->SetUsingAbsoluteLocation(true);
		K->SetUsingAbsoluteRotation(true);
		K->SetUsingAbsoluteScale(true);
		Kugeln.Add(K);
	}
	Schuss.SetNum(Kugeln.Num());

	Flug.Welt = &Stadt->Welt;
	Flug.Setze(Stadt->Start, 0);
	int32 Erster = Anzuege.Num() - 1; // Mark 85
	Anziehe(Erster);

	if (APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		PC->SetInputMode(FInputModeGameOnly());
		PC->SetShowMouseCursor(false);
	}
	if (!Stadt->bFertigeNetze) Sage(TEXT("Einfache Grafik: Der Import ist noch nicht gelaufen"), 8);
}

// Anzug bauen: alle Teile eines Gelenks werden ein Netz, Farbe und Glanz stehen in den Ecken
void AKestrelFigur::Anziehe(int32 Welcher)
{
	using namespace Kestrel;
	if (Anzuege.IsEmpty()) return;
	Anzug = (Welcher % Anzuege.Num() + Anzuege.Num()) % Anzuege.Num();
	const TSharedPtr<FJsonObject> A = Anzuege[Anzug];
	if (!Schrank.Contains(Anzug))
	{
		TArray<uint8> Topf;
		if (!LiesTopf(Wort(A, TEXT("datei")), Topf)) { Sage(TEXT("Dieser Anzug fehlt")); return; }
		TArray<FMeshDescription> Formen;
		Formen.SetNum(GELENKE);
		for (const TSharedPtr<FJsonValue>& W : A->GetArrayField(TEXT("teile")))
		{
			const TSharedPtr<FJsonObject> T = W->AsObject();
			const TSharedPtr<FJsonObject> S = T->GetObjectField(TEXT("stoff"));
			const FLack Lack = { Farbe(S, TEXT("farbe")), static_cast<float>(Zahl(S, TEXT("metall"))), static_cast<float>(Zahl(S, TEXT("rau"), 1)), static_cast<float>(Zahl(S, TEXT("glanz"))), Schalter(S, TEXT("leuchtet")) ? 1.0f : 0.0f };
			Netz(T, Topf, false, Formen[Nummer(Wort(T, TEXT("gelenk")))], &Lack);
		}
		FKAnzugNetze Neu;
		for (const FMeshDescription& F : Formen) Neu.Netze.Add(F.Triangles().Num() ? BaueSchnell(this, F) : nullptr);
		Schrank.Add(Anzug, Neu);
	}
	UMaterialInterface* Lackstoff = Stadt->Stoff(TEXT("M_Anzug"));
	const FKAnzugNetze& Netze = Schrank[Anzug];
	const TSharedPtr<FJsonObject> Gelenke = A->GetObjectField(TEXT("gelenke"));
	for (int32 I = 0; I < GELENKE; I++)
	{
		Teile[I]->SetStaticMesh(Netze.Netze[I]);
		Teile[I]->SetMaterial(0, Lackstoff);
		const TSharedPtr<FJsonObject>* G = nullptr;
		if (Gelenke->TryGetObjectField(NAMEN[I], G))
		{
			GelenkOrt[I] = Vektor(*G, TEXT("ort"));
			GelenkMass[I] = Vektor(*G, TEXT("mass"), FVector::OneVector);
		}
	}
	Duesen.Reset();
	for (const TSharedPtr<FJsonValue>& W : A->GetArrayField(TEXT("duesen")))
	{
		const TSharedPtr<FJsonObject> D = W->AsObject();
		FKDuese Duese;
		Duese.Gelenk = Nummer(Wort(D, TEXT("gelenk")));
		Duese.Ort = Vektor(D, TEXT("ort"));
		Duese.Radius = FMath::Max(0.02, Zahl(D, TEXT("radius"), 0.04));
		Duese.Hand = Duese.Gelenk == ELLBOGEN ? 0 : Duese.Gelenk == ELLBOGEN + 1 ? 1 : -1;
		Duesen.Add(Duese);
	}

	AnzugName = Wort(A, TEXT("name"));
	AnzugNotiz = Wort(A, TEXT("notiz"));
	NameZeit = 4;
	Glut = Farbe(A, TEXT("glut"));
	Flug.Werte.Lies(A->GetObjectField(TEXT("werte")));
	Flug.Name = AnzugName;
	Flug.Gross = Zahl(A, TEXT("groesse"), 1);
	Flug.Buckel = Zahl(A, TEXT("buckel"));
	Flug.Stand = Zahl(A, TEXT("stand"), 1);
	const TArray<double> Weit = Zahlen(A, TEXT("spreizen"));
	Flug.ArmWeit = Weit.Num() > 0 ? Weit[0] : 0;
	Flug.BeinWeit = Weit.Num() > 1 ? Weit[1] : 0;
	Flug.bGleiten = Wort(A, TEXT("schweben")) == TEXT("glide");
	Flug.bAnziehen = Schalter(A, TEXT("anziehen"));
	Flug.bSohlen = Schalter(A, TEXT("sohlen"));
	Flug.TailleOrt = GelenkOrt[TAILLE];
	for (int32 I = 0; I < 2; I++) Flug.SchulterOrt[I] = GelenkOrt[SCHULTER + I];
	if (Flug.bUeberschall && Flug.Werte.Ueberschall <= 0) Flug.Ueber();
	for (UMaterialInstanceDynamic* M : FlammenStoffe) M->SetVectorParameterValue(TEXT("Farbe"), Glut);
	KugelStoff->SetVectorParameterValue(TEXT("Farbe"), Glut);
	Schein->SetLightColor(Glut);
}

void AKestrelFigur::Lese(double Dt, FKEingabe& E)
{
	APlayerController* PC = Cast<APlayerController>(GetController());
	if (!PC) return;
	auto Haelt = [PC](std::initializer_list<FKey> Tasten) { for (const FKey& T : Tasten) if (PC->IsInputKeyDown(T)) return 1.0; return 0.0; };
	auto Drueckt = [PC](const FKey& T) { return PC->WasInputKeyJustPressed(T); };
	E.Vor = Haelt({ EKeys::W, EKeys::Up }) - Haelt({ EKeys::S, EKeys::Down });
	E.Rechts = Haelt({ EKeys::D, EKeys::Right }) - Haelt({ EKeys::A, EKeys::Left });
	E.Hoch = Haelt({ EKeys::SpaceBar }) - Haelt({ EKeys::C });
	E.bSchub = Haelt({ EKeys::LeftShift, EKeys::RightShift }) > 0;

	// Unreal rechnet Mausschritte mal 0,07; im Browser sind es 0,0024 Bogenmaß je Bildpunkt
	float MX = 0, MY = 0;
	PC->GetInputMouseDelta(MX, MY);
	Gier -= MX / 0.07 * 0.0024;
	Nick = FMath::Clamp(Nick + MY / 0.07 * 0.0024, -1.3, 1.3);

	if (Drueckt(EKeys::Q)) { const FString Warum = Flug.Ueber(); if (!Warum.IsEmpty()) Sage(Warum); }
	if (Drueckt(EKeys::E)) Flug.Rolle(E.Rechts < 0 ? -1 : 1);
	if (Drueckt(EKeys::H) || Drueckt(EKeys::F1)) bHilfe = !bHilfe;
	if (Drueckt(EKeys::R)) { Flug.Setze(Stadt->Start, 0); Gier = Nick = 0; }
	if (Drueckt(EKeys::MouseScrollUp) || Drueckt(EKeys::X)) Anziehe(Anzug + 1);
	if (Drueckt(EKeys::MouseScrollDown) || Drueckt(EKeys::Y)) Anziehe(Anzug - 1);
	if (Drueckt(EKeys::F11)) PC->ConsoleCommand(TEXT("togglefullscreen"));
	EscZeit = FMath::Max(0.0, EscZeit - Dt);
	if (Drueckt(EKeys::Escape))
	{
		if (EscZeit > 0) PC->ConsoleCommand(TEXT("quit"));
		EscZeit = 2.5;
		Sage(TEXT("Noch einmal Esc drücken, um das Spiel zu beenden"));
	}

	// Schuss: vom Arm zum Punkt unter dem Fadenkreuz
	if (PC->IsInputKeyDown(EKeys::LeftMouseButton) && Flug.Schiesse())
	{
		const FVector Oben = FVector(Auge->GetComponentLocation()) / 100;
		const FVector Ziel = FVector(Oben.X, Oben.Z, Oben.Y) + Blickrichtung(Gier, Nick) * 130;
		const FVector Arm = Teile[SCHULTER + (Flug.Schussseite < 0 ? 0 : 1)]->GetComponentLocation() / 100;
		for (FKSchuss& S : Schuss) if (S.Leben <= 0)
		{
			S.Ort = FVector(Arm.X, Arm.Z, Arm.Y);
			S.Tempo = (Ziel - S.Ort).GetSafeNormal();
			S.Ort += S.Tempo * 0.8;
			S.Tempo *= Flug.Werte.SchussTempo;
			S.Leben = Flug.Werte.SchussLeben;
			break;
		}
	}
}

void AKestrelFigur::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	HinweisZeit -= DeltaSeconds;
	NameZeit -= DeltaSeconds;
	if (!bBereit) return;
	const double Dt = FMath::Clamp(static_cast<double>(DeltaSeconds), 0.0001, 0.05);
	Uhr += Dt;
	FKEingabe E;
	Lese(Dt, E);
	Stadt->Fahre(Dt, Flug.Ort);
	Flug.Schritt(Dt, E, Gier, Nick);
	for (const FKMeldung& M : Flug.Meldungen)
	{
		switch (M.Art)
		{
		case EKEreignis::Start: Wackeln = 1; Stoss = 15; break;
		case EKEreignis::Knall: Wackeln = FMath::Max(Wackeln, 0.75); Stoss = 9; if (Flug.Werte.Ueberschall > 0 && !Flug.bUeberschall) Sage(TEXT("Mit Q auf Überschall gehen")); break;
		case EKEreignis::Mach: Wackeln = 1; Stoss = 14; Sage(TEXT("Mach 1 durchbrochen")); break;
		case EKEreignis::Rakete: Wackeln = FMath::Max(Wackeln, 0.4); break;
		case EKEreignis::Aufprall: Wackeln = 1; break;
		case EKEreignis::Faust: Wackeln = 1; Stoss = 6; break;
		case EKEreignis::Landung: Wackeln = FMath::Max(Wackeln, M.Staerke * 0.75); break;
		default: break;
		}
	}
	Flug.Meldungen.Reset();
	const int32 Ring = Stadt->PruefeRing(Flug.Ort + FVector(0, 1.1, 0), Dt);
	if (Ring == 1) Sage(FString::Printf(TEXT("Ring %d von %d"), Stadt->Ring, Stadt->Ringe.Num()), 1.2);
	if (Ring == 2) Sage(FString::Printf(TEXT("Runde fertig in %.1f Sekunden"), Stadt->Runde), 5);
	Zeige(Dt);
	Schuesse(Dt);
	Kamera(Dt);
}

void AKestrelFigur::Zeige(double Dt)
{
	using namespace Kestrel;
	SetActorLocation(Ort(Flug.Ort));
	Wurzel->SetWorldScale3D(FVector(Flug.Gross));
	auto Setz = [&](int32 I, const FVector& Wo, const FQuat& Dreh)
	{
		Teile[I]->SetRelativeTransform(FTransform(Drehung(Dreh), Ort(Wo), FVector(GelenkMass[I].X, GelenkMass[I].Z, GelenkMass[I].Y)));
	};
	Setz(RUMPF, Flug.RumpfOrt, Flug.Rumpf);
	Setz(TAILLE, GelenkOrt[TAILLE], Flug.Taille);
	Setz(KOPF, GelenkOrt[KOPF], Flug.Kopf);
	Setz(MASKE, GelenkOrt[MASKE], FQuat::Identity);
	for (int32 I = 0; I < 2; I++)
	{
		Setz(SCHULTER + I, GelenkOrt[SCHULTER + I], Flug.Schulter[I]);
		Setz(ELLBOGEN + I, GelenkOrt[ELLBOGEN + I], Flug.Ellbogen[I]);
		Setz(HUEFTE + I, FVector((I ? 1 : -1) * Flug.HuefteX, GelenkOrt[HUEFTE + I].Y, GelenkOrt[HUEFTE + I].Z), Flug.Huefte[I]);
		Setz(KNIE + I, GelenkOrt[KNIE + I], Flug.Knie[I]);
		Setz(FUSS + I, GelenkOrt[FUSS + I], Flug.Fuss[I]);
	}

	// Düsen: ein Kegel mit der Spitze nach unten. Der Kegel von Unreal ist 1 m hoch und 1 m breit, Mitte im Ursprung
	const double Breit = 0.75 + FMath::Min(Flug.Kraft, 2.0) * 0.35;
	for (int32 I = 0; I < Flammen.Num(); I++)
	{
		const bool bGibt = Duesen.IsValidIndex(I);
		const double Offen = bGibt && Duesen[I].Hand >= 0 ? 1 - Flug.Leise[Duesen[I].Hand] : 1;
		const bool bAn = bGibt && Flug.Kraft > 0.03 && Offen > 0.05;
		Flammen[I]->SetVisibility(bAn);
		if (!bAn) continue;
		const FKDuese& D = Duesen[I];
		if (Flammen[I]->GetAttachParent() != Teile[D.Gelenk].Get()) Flammen[I]->AttachToComponent(Teile[D.Gelenk].Get(), FAttachmentTransformRules::KeepRelativeTransform);
		const double Lang = (Flug.Kraft + Flug.Verschmolzen * 1.5) * Offen * FMath::FRandRange(0.8, 1.15);
		const double Dick = D.Radius * 2 * Breit * Offen;
		Flammen[I]->SetRelativeTransform(FTransform(FQuat(FVector(1, 0, 0), UE_DOUBLE_PI), Ort(D.Ort - FVector(0, Lang / 2, 0)), FVector(Dick, Dick, Lang)));
	}
	Schein->SetIntensity(static_cast<float>(FMath::Min(Flug.Kraft, 3.0) * 1500));
}

void AKestrelFigur::Schuesse(double Dt)
{
	for (int32 I = 0; I < Schuss.Num(); I++)
	{
		FKSchuss& S = Schuss[I];
		if (S.Leben > 0)
		{
			S.Leben -= Dt;
			const int32 Schritte = FMath::Max(1, FMath::CeilToInt32(S.Tempo.Size() * Dt / 0.4));
			for (int32 K = 0; K < Schritte && S.Leben > 0; K++)
			{
				S.Ort += S.Tempo * (Dt / Schritte);
				if (Stadt->Welt.Belegt(S.Ort)) S.Leben = 0;
			}
			const double Dick = 0.09 * FMath::Sqrt(Flug.Werte.SchussGroesse);
			Kugeln[I]->SetWorldTransform(FTransform(FRotationMatrix::MakeFromZ(Kestrel::Richtung(S.Tempo)).ToQuat(), Kestrel::Ort(S.Ort), FVector(Dick, Dick, 1.6)));
		}
		Kugeln[I]->SetVisibility(S.Leben > 0);
	}
}

// ---------- Kamera ----------

bool AKestrelFigur::Platz(const FVector& P) const
{
	const FKestrelWelt& W = Stadt->Welt;
	if (W.Belegt(P)) return false;
	for (const FVector& A : { FVector(LINSE, 0, 0), FVector(0, LINSE, 0), FVector(0, 0, LINSE) }) if (W.Belegt(P + A) || W.Belegt(P - A)) return false;
	return true;
}

double AKestrelFigur::Frei(const FVector& Dreh, const FVector& Weg, double Will) const
{
	double Bis = 0;
	for (double D = 0.25; D < Will; D += 0.25)
	{
		if (!Platz(Dreh - Weg * D)) return Bis;
		Bis = D;
	}
	return Will;
}

void AKestrelFigur::Kamera(double Dt)
{
	const double Gross = Flug.Gross;
	const FVector Blick = Blickrichtung(Gier, Nick);
	Abstand = Dampf(Abstand, (Flug.bUeberschall ? 11 : Flug.bSchub ? 9.5 : Flug.bFliegt ? 7.5 : 6) * Gross, 4, Dt);
	// Die Kamera hängt etwas nach, so werden Beschleunigen und Bremsen spürbar
	Nachlauf = FMath::Lerp(Nachlauf, (Flug.Tempo * -0.035).GetClampedToMaxSize(1.7), 1 - FMath::Exp(-5 * Dt));

	// Drehpunkt über der Figur. Unter Decken rutscht er nur so hoch, wie Platz ist
	const double Tief = 1.3 * Gross, Hoch = 2.5 * Gross;
	double Steigt = Tief;
	while (Steigt < Hoch && Platz(Flug.Ort + FVector(0, Steigt + 0.1, 0))) Steigt += 0.1;
	DrehHoehe = Steigt < DrehHoehe ? Steigt : FMath::Min(Steigt, Dampf(DrehHoehe, Hoch, 5, Dt));
	FVector Dreh = Flug.Ort + FVector(0, DrehHoehe, 0);
	if (Platz(Dreh + Nachlauf)) Dreh += Nachlauf;

	double Weit = Frei(Dreh, Blick, Abstand);
	FVector Ort = Dreh - Blick * Weit;
	const double Boden = Stadt->Welt.Boden(Ort.X, Ort.Z, Ort.Y - 0.9) + 0.5;
	if (Ort.Y < Boden) Ort.Y = Boden;
	Teile[RUMPF]->SetHiddenInGame(Weit < 0.95 * Gross, true); // so nah, dass man in der Figur säße

	Wackeln = FMath::Max(0.0, Wackeln - Dt * 1.5);
	Stoss = Dampf(Stoss, 0, 6, Dt);
	const double Ruck = FMath::Max(Wackeln * Wackeln, Flug.bUeberschall ? Flug.Verschmolzen * 0.05 : 0.0);
	Ort.X += FMath::Sin(Uhr * 71) * Ruck * 0.45;
	Ort.Y += FMath::Sin(Uhr * 83 + 1) * Ruck * 0.45;
	const double Kipp = FMath::Sin(Uhr * 59 + 2) * Ruck * 0.05 - Flug.Lage() * 0.1;
	FRotator R = Kestrel::Richtung(Blick).Rotation();
	R.Roll = -FMath::RadiansToDegrees(Kipp);
	Auge->SetWorldLocationAndRotation(Kestrel::Ort(Ort), R);

	// Im Browser zählt der Blickwinkel senkrecht, in Unreal waagerecht
	Sicht = Dampf(Sicht, Flug.bUeberschall ? 84 + 16 * Flug.Verschmolzen : Flug.bSchub ? 84 : 65, 4, Dt);
	FVector2D Bild(1920, 1080);
	if (GetWorld()->GetGameViewport()) GetWorld()->GetGameViewport()->GetViewportSize(Bild);
	const double Seiten = Bild.Y > 0 ? Bild.X / Bild.Y : 16.0 / 9.0;
	Auge->SetFieldOfView(static_cast<float>(FMath::RadiansToDegrees(2 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Sicht + Stoss) / 2) * Seiten))));
}
