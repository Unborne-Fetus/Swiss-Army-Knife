#include "Containers/Ticker.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/DateTime.h"
#include "Misc/Guid.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "Serialization/JsonSerializer.h"
#include "FGBuildableSubsystem.h"
#include "FGCentralStorageSubsystem.h"
#include "FGInventoryComponent.h"
#include "FGItemDescriptor.h"
#include "Buildables/FGBuildableStorage.h"

class FSwissArmyKnifeTelemetry final : public IModuleInterface
{
public:
    void StartupModule() override
    {
        WriterId = FGuid::NewGuid().ToString(EGuidFormats::Digits);
        TickerHandle = FTSTicker::GetCoreTicker().AddTicker(
            FTickerDelegate::CreateRaw(this, &FSwissArmyKnifeTelemetry::Sample), 5.0f);
    }

    void ShutdownModule() override
    {
        if (TickerHandle.IsValid()) FTSTicker::GetCoreTicker().RemoveTicker(TickerHandle);
    }

private:
    FTSTicker::FDelegateHandle TickerHandle;
    TWeakObjectPtr<UWorld> CurrentWorld;
    FString WriterId;
    FString SessionId;

    struct FCounts { int64 Stored = 0; int64 Depot = 0; };

    bool Sample(float)
    {
        if (!GEngine || !IsInGameThread()) return true;
        UWorld* World = nullptr;
        for (const FWorldContext& Context : GEngine->GetWorldContexts())
        {
            UWorld* Candidate = Context.World();
            if (IsValid(Candidate) && Candidate->IsGameWorld() && Candidate->HasBegunPlay() &&
                Candidate->GetNetMode() != NM_Client)
            {
                World = Candidate;
                break;
            }
        }
        if (!World) { CurrentWorld.Reset(); return true; }
        AFGBuildableSubsystem* Buildables = AFGBuildableSubsystem::Get(World);
        if (!IsValid(Buildables)) return true;
        if (CurrentWorld.Get() != World)
        {
            CurrentWorld = World;
            SessionId = FGuid::NewGuid().ToString(EGuidFormats::Digits);
        }

        TMap<TSubclassOf<UFGItemDescriptor>, FCounts> Totals;
        TArray<AFGBuildableStorage*> Containers;
        Buildables->GetTypedBuildable<AFGBuildableStorage>(Containers);
        TArray<FInventoryStack> Stacks;
        for (AFGBuildableStorage* Container : Containers)
        {
            if (!IsValid(Container)) continue;
            const UFGInventoryComponent* Inventory = Container->GetStorageInventory();
            if (!IsValid(Inventory)) continue;
            Stacks.Reset();
            Inventory->GetInventoryStacks(Stacks);
            for (const FInventoryStack& Stack : Stacks)
            {
                const auto ItemClass = Stack.Item.GetItemClass();
                if (ItemClass && Stack.NumItems > 0)
                    Totals.FindOrAdd(ItemClass).Stored += Stack.NumItems;
            }
        }

        if (AFGCentralStorageSubsystem* Depot = AFGCentralStorageSubsystem::Get(World); IsValid(Depot))
        {
            TArray<FItemAmount> DepotItems;
            Depot->GetAllItemsFromCentralStorage(DepotItems);
            for (const FItemAmount& Entry : DepotItems)
                if (Entry.ItemClass && Entry.Amount > 0)
                    Totals.FindOrAdd(Entry.ItemClass).Depot += Entry.Amount;
        }

        TArray<TSharedPtr<FJsonValue>> Items;
        for (const auto& Pair : Totals)
        {
            TSharedRef<FJsonObject> Item = MakeShared<FJsonObject>();
            Item->SetStringField(TEXT("id"), Pair.Key->GetName());
            Item->SetNumberField(TEXT("stored"), static_cast<double>(Pair.Value.Stored));
            Item->SetNumberField(TEXT("cloud"), static_cast<double>(Pair.Value.Depot));
            Items.Add(MakeShared<FJsonValueObject>(Item));
        }
        TSharedRef<FJsonObject> Snapshot = MakeShared<FJsonObject>();
        Snapshot->SetNumberField(TEXT("schema"), 1);
        Snapshot->SetStringField(TEXT("session"), SessionId);
        Snapshot->SetStringField(TEXT("capturedAt"), FDateTime::UtcNow().ToIso8601());
        Snapshot->SetArrayField(TEXT("items"), Items);
        FString Json;
        auto Writer = TJsonWriterFactory<>::Create(&Json);
        if (!FJsonSerializer::Serialize(Snapshot, Writer)) return true;

        const FString Folder = FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("SwissArmyKnife"));
        IFileManager& Files = IFileManager::Get();
        if (!Files.DirectoryExists(*Folder) && !Files.MakeDirectory(*Folder, true)) return true;
        const FString Temp = FPaths::Combine(Folder, TEXT("telemetry-") + WriterId + TEXT(".tmp"));
        const FString Final = FPaths::Combine(Folder, TEXT("telemetry.json"));
        if (FFileHelper::SaveStringToFile(Json, *Temp, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
            Files.Move(*Final, *Temp, true, false, false, true);
        return true;
    }
};

IMPLEMENT_MODULE(FSwissArmyKnifeTelemetry, SwissArmyKnifeTelemetry)
