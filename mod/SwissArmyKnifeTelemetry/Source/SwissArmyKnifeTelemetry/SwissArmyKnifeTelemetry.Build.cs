using UnrealBuildTool;

public class SwissArmyKnifeTelemetry : ModuleRules
{
    public SwissArmyKnifeTelemetry(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.AddRange(
            new[] { "Core", "CoreUObject", "Engine", "FactoryGame", "Json" });
    }
}
