using UnrealBuildTool;

public class Kestrel : ModuleRules
{
	public Kestrel(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "MeshDescription", "StaticMeshDescription", "Slate", "SlateCore" });
		bUseUnity = false; // kleine Dateien mit eigenen Kurznamen
		if (Target.bBuildEditor) PrivateDependencyModuleNames.AddRange(new string[] { "UnrealEd", "AssetRegistry" });
	}
}
