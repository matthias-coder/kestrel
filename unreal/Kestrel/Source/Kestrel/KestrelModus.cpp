#include "KestrelModus.h"
#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Fonts/SlateFontInfo.h"
#include "KestrelDaten.h"
#include "KestrelFigur.h"
#include "KestrelStadt.h"

AKestrelModus::AKestrelModus()
{
	DefaultPawnClass = AKestrelFigur::StaticClass();
	HUDClass = AKestrelAnzeige::StaticClass();
}

void AKestrelAnzeige::Schreibe(const FString& Text, double X, double Y, double Gross, const FLinearColor& Farbe, bool bMitte)
{
	static TWeakObjectPtr<UFont> Schrift;
	if (!Schrift.IsValid()) Schrift = LoadObject<UFont>(nullptr, TEXT("/Engine/EngineFonts/Roboto.Roboto"));
	if (!Schrift.IsValid()) Schrift = GEngine->GetMediumFont();
	FCanvasTextItem T(FVector2D(X, Y), FText::FromString(Text), FSlateFontInfo(Schrift.Get(), static_cast<float>(Gross * M)), Farbe);
	T.bCentreX = bMitte;
	T.EnableShadow(FLinearColor(0, 0, 0, 0.7f));
	Canvas->DrawItem(T);
}

void AKestrelAnzeige::Balken(double X, double Y, double Breit, double Hoch, double Anteil, const FLinearColor& Farbe)
{
	DrawRect(FLinearColor(0, 0, 0, 0.45f), static_cast<float>(X), static_cast<float>(Y), static_cast<float>(Breit), static_cast<float>(Hoch));
	DrawRect(Farbe, static_cast<float>(X), static_cast<float>(Y), static_cast<float>(Breit * FMath::Clamp(Anteil, 0.0, 1.0)), static_cast<float>(Hoch));
}

void AKestrelAnzeige::DrawHUD()
{
	Super::DrawHUD();
	const AKestrelFigur* F = Cast<AKestrelFigur>(GetOwningPawn());
	if (!F || !Canvas) return;
	const double B = Canvas->ClipX, H = Canvas->ClipY;
	M = H / 1080;
	const FLinearColor Weiss(1, 1, 1), Bernstein(1.0f, 0.55f, 0.1f);
	const FLinearColor Ton = FMath::Lerp(F->Glut, Weiss, 0.35f);
	if (F->HinweisZeit > 0) Schreibe(F->Hinweis, B / 2, H * 0.2, 24, Weiss, true);
	if (!F->bBereit) return;
	const FKestrelFlug& L = F->Flug;

	// Fadenkreuz
	DrawRect(Ton, static_cast<float>(B / 2 - 1.5 * M), static_cast<float>(H / 2 - 1.5 * M), static_cast<float>(3 * M), static_cast<float>(3 * M));
	for (const int32 S : { -1, 1 })
	{
		DrawLine(static_cast<float>(B / 2 + S * 9 * M), static_cast<float>(H / 2), static_cast<float>(B / 2 + S * 18 * M), static_cast<float>(H / 2), Ton, static_cast<float>(1.5 * M));
	}

	// Anzugdaten unten links
	const double X = 48 * M, Y = H - 200 * M, Breit = 300 * M;
	const double Tempo = FKestrelFlug::Anzeige(L.Schnelle());
	Schreibe(FString::Printf(TEXT("%.0f km/h"), Tempo * 3.6), X, Y - 14 * M, 34, Weiss);
	Schreibe(FString::Printf(TEXT("Mach %.2f"), Tempo / 343), X + 230 * M, Y + 6 * M, 14, Ton);
	Balken(X, Y + 50 * M, Breit, 5 * M, L.Schnelle() / FMath::Max(1.0, L.bUeberschall ? L.Werte.Ueberschall : L.Werte.Schub), Weiss);
	Schreibe(FString::Printf(TEXT("Energie %.0f %%"), L.Energie), X, Y + 62 * M, 14, L.bErschoepft ? Bernstein : Weiss);
	Balken(X, Y + 88 * M, Breit, 9 * M, L.Energie / 100, L.Energie < 25 ? Bernstein : Ton);
	Schreibe(FString::Printf(TEXT("Höhe %.0f m"), FMath::Max(0.0, L.Hoehe)), X, Y + 104 * M, 14, Weiss);
	Schreibe(F->AnzugName, X, Y + 130 * M, 18, Ton);
	if (F->NameZeit > 0)
	{
		Schreibe(F->AnzugName, B / 2, H * 0.74, 32, Ton, true);
		Schreibe(F->AnzugNotiz, B / 2, H * 0.74 + 48 * M, 15, Weiss, true);
	}

	// Ringkurs oben links, Schild am nächsten Ring
	const AKestrelStadt* S = F->Stadt;
	Schreibe(FString::Printf(TEXT("Ringe %d/%d"), S->Ring, S->Ringe.Num()), X, 40 * M, 18, Weiss);
	if (S->bRunde) Schreibe(FString::Printf(TEXT("Zeit %.1f s"), S->Runde), X, 68 * M, 14, Ton);
	if (S->Bestzeit > 0) Schreibe(FString::Printf(TEXT("Beste Runde %.1f s"), S->Bestzeit), X, 90 * M, 14, Weiss);
	if (S->Ringe.IsValidIndex(S->Ring))
	{
		const FVector Ziel = S->Ringe[S->Ring];
		const FVector P = Project(Kestrel::Ort(Ziel + FVector(0, 9, 0)));
		if (P.Z > 0 && P.X > 0 && P.X < B && P.Y > 0 && P.Y < H) Schreibe(FString::Printf(TEXT("%.0f m"), FVector::Dist(Ziel, L.Ort)), P.X, P.Y, 15, FLinearColor(0.4f, 0.75f, 1.0f), true);
	}

	if (F->bHilfe)
	{
		const TCHAR* Zeilen[] = { TEXT("Maus: umsehen"), TEXT("W A S D: fliegen, laufen"), TEXT("Leertaste: abheben, hoch"), TEXT("C: runter, landen"), TEXT("Umschalt: Schub"), TEXT("Q: Überschall"), TEXT("E: Rolle"),
			TEXT("Linksklick: schießen"), TEXT("Mausrad oder X / Y: Anzug wechseln"), TEXT("R: zurück zum Turm"), TEXT("F11: Vollbild"), TEXT("Esc zweimal: beenden"), TEXT("H: Hilfe aus") };
		double Hoehe = 40 * M;
		for (const TCHAR* Z : Zeilen) { Schreibe(Z, B - 360 * M, Hoehe, 14, Weiss); Hoehe += 25 * M; }
	}
}
