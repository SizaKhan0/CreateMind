import { GenerationStudio } from './GenerationStudio';

export default function VideoPage() {
  return (
    <GenerationStudio
      modality="video"
      titleKey="video.title"
      subtitleKey="video.subtitle"
      promptKey="video.prompt"
      placeholderKey="video.prompt.placeholder"
      submitKey="video.generate"
      part2Key="video.part2"
      emptyKey="video.empty"
    />
  );
}
